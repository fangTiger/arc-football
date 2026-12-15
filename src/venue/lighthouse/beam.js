import * as THREE from 'three';
import { bus } from '../../bus.js';
import { glowTex } from '../../world/kit.js';

export const beamColors = { blue: '#57b8ff', white: '#edf6ff', gold: '#ffc45c' };
export const lampHeight = 49.75;
const down = new THREE.Vector3(0, -1, 0);
const origin = new THREE.Vector3(0, lampHeight, 0);
const turn = .65;
const { lerp, smoothstep } = THREE.MathUtils;

export function createLighthouseBeam(group) {
  const uniforms = { hue: { value: new THREE.Color() }, clock: { value: 0 }, strength: { value: 0 } };
  const geometry = new THREE.CylinderGeometry(.035, 1, 1, 24, 1, true).translate(0, -.5, 0);
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 coords;
      varying vec3 normalView, eye;
      void main() {
        coords = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        eye = -mv.xyz;
        normalView = normalMatrix * normal;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 hue;
      uniform float clock, strength;
      varying vec2 coords;
      varying vec3 normalView, eye;
      void main() {
        float soft = .14 + .86 * pow(abs(dot(normalize(normalView), normalize(eye))), .85);
        float noise = .78 + .15 * sin(coords.y * 153. + sin(coords.x * 62.) + clock * 4.)
                          + .07 * sin(coords.y * 511. - clock * 15.);
        float fade = smoothstep(0., .14, coords.y) * (1. - smoothstep(.994, 1., coords.y));
        gl_FragColor = vec4(hue, strength * noise * soft * fade * mix(.45, 1., coords.y));
      }`,
  });
  const beam = new THREE.Mesh(geometry, material);
  beam.position.copy(origin);
  beam.userData.lodKeep = true;
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  spot.visible = false;
  spot.userData.lodKeep = true;
  group.add(beam, spot);

  const direction = new THREE.Vector3(0, -.1, -1).normalize();
  const aim = new THREE.Vector3(), landing = new THREE.Vector3(), cruise = new THREE.Vector3();
  const from = new THREE.Quaternion(), goal = new THREE.Quaternion();
  const queue = [];
  let active, began = -Infinity, fromLength = 540, fromWidth = 17, length = 540, width = 17;
  let returning = false, following;
  const pursuit = new THREE.Vector3();

  function start(now, action, audible = true) {
    began = now;
    from.copy(beam.quaternion);
    fromLength = length;
    fromWidth = width;
    active = action;
    returning = !action;
    if (!action) return;
    landing.fromArray(action.landing.position).sub(group.position);
    aim.copy(landing).sub(origin);
    goal.setFromUnitVectors(down, aim.clone().normalize());
    if (audible) bus.emit('lighthouse:sound', action.tier);
  }

  return {
    direction, spot,
    get tier() { return active?.tier; },
    get active() { return active; },
    enqueue(action) {
      if (action.members) {
        for (let i = queue.length - 1; i >= 0; i--) {
          const { tx, logIndex } = queue[i].ref;
          if (action.members.some(member => member.ref.tx === tx && member.ref.logIndex === logIndex)) queue.splice(i, 1);
        }
      }
      queue.push(action);
    },
    clear() {
      queue.length = 0;
      active = undefined;
      began = -Infinity;
      returning = false;
      spot.visible = false;
      following = undefined;
    },
    snapshot() {
      return { tier: following ?? active?.tier ?? null, type: following ? 'sleigh' : active?.type ?? 'cruise', landing: active?.landing.place ?? null,
        locked: spot.visible, direction: direction.toArray() };
    },
    update(now, onStart, visible = true, follow) {
      following = visible ? follow?.tier : undefined;
      if (active && now - began >= turn + active.durationMs / 1000) start(now);
      if (!active && queue.length) {
        start(now, queue.shift(), visible);
        onStart?.(active);
      }
      beam.visible = visible;
      const progress = smoothstep(now - began, 0, turn);
      const angle = Math.sin(now * .11) * 1.15;
      cruise.set(Math.sin(angle), -.085, -Math.cos(angle)).normalize();
      if (!active) goal.setFromUnitVectors(down, cruise);
      beam.quaternion.copy(from).slerp(goal, active || returning ? progress : 1);
      direction.copy(down).applyQuaternion(beam.quaternion);
      length = lerp(fromLength, active ? aim.length() : 540, progress);
      width = lerp(fromWidth, active?.type === 'pod' ? 42 : active ? 23 : 17, progress);
      beam.scale.set(width, length, width);
      const color = active ? beamColors[active.tier] : '#fff0c4';
      uniforms.hue.value.set(color).multiplyScalar(active ? 1.9 : 1.15);
      uniforms.clock.value = now;
      uniforms.strength.value = active ? .55 : .16;
      spot.visible = Boolean(visible && active && progress === 1);
      if (spot.visible) {
        spot.position.copy(landing).y += .65;
        spot.scale.setScalar(width * 3.1);
        spot.material.color.set(color).multiplyScalar(2.2);
        spot.material.opacity = .76 + .12 * Math.sin(now * 4);
      }
      if (following) {
        pursuit.copy(follow.target).sub(group.position).sub(origin);
        beam.scale.set(17, pursuit.length(), 17);
        direction.copy(pursuit).normalize();
        beam.quaternion.setFromUnitVectors(down, direction);
        uniforms.hue.value.set(beamColors[following]).multiplyScalar(1.5);
        uniforms.strength.value = .42;
        spot.visible = false;
      }
    },
  };
}
