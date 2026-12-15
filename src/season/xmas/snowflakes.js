import { AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { rng } from '../../world/kit.js';

export function createSnowflakes(scene) {
  const capacity = 1600;
  const plane = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry().copy(plane);
  plane.dispose();
  geometry.setAttribute('aFlake', new InstancedBufferAttribute(Float32Array.from({ length: capacity * 4 }, rng(62412)), 4));
  const uniforms = { uTime: { value: 0 }, uAspect: { value: 1 }, uGust: { value: 0 }, uSnow: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    vertexShader: `attribute vec4 aFlake;
      uniform float uTime, uAspect, uGust, uSnow;
      varying vec2 vUv; varying float vSoft, vLight;
      void main() {
        float layer = aFlake.z;
        float nearFlake = step(.965, layer);
        float speed = mix(.024, .071, layer * layer);
        float y = fract(aFlake.y - uTime * speed);
        float swing = sin(uTime * mix(.57, 1.13, aFlake.w) + aFlake.y * 62.) * (.006 + layer * .012);
        float x = fract(aFlake.x + swing + uTime * uGust * mix(.032, .095, layer));
        vec2 center = vec2(x, y) * 2.11 - 1.055;
        float size = (mix(.0023, .012, layer * layer) + nearFlake * .017) * mix(.74, 1., uSnow);
        vUv = uv;
        vSoft = mix(.13, .47, nearFlake);
        vLight = mix(.28, .74, aFlake.w) * (1. - nearFlake * .56)
          * smoothstep(0., .055, y) * (1. - smoothstep(.94, 1., y));
        gl_Position = vec4(center + position.xy * size / vec2(uAspect, 1.), 0., 1.);
      }`,
    fragmentShader: `varying vec2 vUv; varying float vSoft, vLight;
      void main() {
        float alpha = 1. - smoothstep(.49 - vSoft, .5, length(vUv - .5));
        gl_FragColor = vec4(.77, .85, .96, alpha * vLight * .61);
      }`,
  });
  const flakes = new Mesh(geometry, material);
  flakes.name = 'city-weather-snow';
  flakes.renderOrder = 50;
  flakes.frustumCulled = false;
  flakes.visible = false;
  scene.add(flakes);
  let midnight = 1;
  return {
    midnight(value) { midnight = value; },
    paint(amount, at, camera, gust) {
      amount *= midnight;
      flakes.visible = amount > 0;
      geometry.instanceCount = Math.ceil(capacity * amount);
      if (!flakes.visible) return 0;
      uniforms.uTime.value = at / 1000;
      uniforms.uAspect.value = camera.aspect;
      uniforms.uGust.value = gust;
      uniforms.uSnow.value = amount;
      return geometry.instanceCount;
    },
    dispose() {
      flakes.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
