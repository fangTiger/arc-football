import { AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { soundControls } from '../ui/sound.js';
import { rng } from './kit.js';

export function createWeatherEffects(scene) {
  const capacity = 500, plane = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry().copy(plane);
  plane.dispose();
  const random = rng(96751);
  geometry.setAttribute('aRain', new InstancedBufferAttribute(Float32Array.from({ length: capacity * 4 }, random), 4));
  const uniforms = { uTime: { value: 0 }, uRain: { value: 0 }, uAspect: { value: 1 }, uRoam: { value: 0 }, uWind: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    vertexShader: `attribute vec4 aRain; uniform float uTime, uAspect, uRoam, uWind;
      varying vec2 vDrop; varying float vLevel;
      void main(){
        // 雨丝固定在相机前的视域里，共用一层实例，不随街区尺度缩小。
        float speed = mix(.63, 1.38, aRain.z);
        float age = fract(aRain.y - uTime * speed);
        float slant = uWind * mix(.8, 1.2, aRain.w);
        float x = fract(aRain.x + age * slant * .57);
        vec2 center = vec2(x, age) * 2.17 - 1.085;
        float lengthY = mix(.025, .085, aRain.z * aRain.z) * mix(1., .9, uRoam);
        vec2 tip = vec2(position.x * .0043 + position.y * lengthY * slant, position.y * lengthY);
        vDrop = uv;
        vLevel = mix(.32, 1., aRain.w) * smoothstep(0., .065, age) * (1. - smoothstep(.93, 1., age));
        gl_Position = vec4(center + tip / vec2(uAspect, 1.), 0., 1.);
      }`,
    fragmentShader: `uniform float uRain; varying vec2 vDrop; varying float vLevel;
      void main(){
        float edge = 1. - smoothstep(.08, .5, abs(vDrop.x - .5));
        float taper = smoothstep(0., .24, vDrop.y) * (1. - smoothstep(.35, 1., vDrop.y));
        gl_FragColor = vec4(.34, .48, .65, edge * taper * vLevel * uRain * .34);
      }`,
  });
  const rain = new Mesh(geometry, material);
  rain.name = 'city-weather-rain';
  rain.frustumCulled = false;
  rain.renderOrder = 50;
  rain.visible = false;
  scene.add(rain);
  let thunderBuffer;
  const voices = new Set();
  function quiet() {
    for (const voice of voices) voice.stop();
    voices.clear();
  }
  return {
    rain(amount, at, camera, roam, wind) {
      rain.visible = amount > .015;
      if (!rain.visible) return 0;
      geometry.instanceCount = Math.ceil((roam ? 340 : capacity) * amount);
      uniforms.uRain.value = .5 + amount * .5;
      uniforms.uTime.value = at / 1000;
      uniforms.uAspect.value = camera.aspect;
      uniforms.uRoam.value = Number(roam);
      uniforms.uWind.value = wind;
      return geometry.instanceCount;
    },
    thunder() {
      const output = soundControls?.citySfxOutput();
      if (!output || output.context.state !== 'running') return;
      const { context, destination } = output;
      if (!thunderBuffer) {
        thunderBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * 2.2), context.sampleRate);
        const data = thunderBuffer.getChannelData(0);
        let rumble = 0;
        for (let i = 0; i < data.length; i++) {
          rumble = .985 * rumble + .14 * (random() * 2 - 1);
          data[i] = rumble * Math.sin(Math.PI * Math.min(1, i / (data.length * .79))) ** 2;
        }
      }
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = thunderBuffer;
      gain.gain.value = .07;
      source.connect(gain).connect(destination);
      source.onended = () => {
        voices.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      voices.add(source);
      source.start(context.currentTime + .42);
    },
    quiet,
    dispose() {
      quiet();
      rain.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
