import * as THREE from 'three';
import { canvasTexture } from './scene-kit.js';

export const hash = value => {
  let code = 2166136261;
  for (const char of value) code = Math.imul(code ^ char.charCodeAt(0), 16777619);
  return code >>> 0;
};

export const surface = (color, options) => new THREE.MeshStandardMaterial({ color, roughness: .76, ...options });
export const lit = color => new THREE.MeshBasicMaterial({ color });
export const cube = new THREE.BoxGeometry();

export function mesh(root, geometry, material, x, y, z, w = 1, h = 1, d = 1) {
  const piece = new THREE.Mesh(geometry, material);
  piece.position.set(x, y, z);
  piece.scale.set(w, h, d);
  root.add(piece);
  return piece;
}

export function batch(root, geometry, material, capacity) {
  const object = new THREE.InstancedMesh(geometry, material, capacity);
  object.count = 0;
  object.frustumCulled = false;
  root.add(object);
  return object;
}

const dummy = new THREE.Object3D();
const color = new THREE.Color();
export function instance(object, index, x, y, z, w = 1, h = 1, d = 1, tint, yaw = 0, tilt = 0) {
  dummy.position.set(x, y, z);
  dummy.scale.set(w, h, d);
  dummy.rotation.set(0, yaw, tilt);
  dummy.updateMatrix();
  object.setMatrixAt(index, dummy.matrix);
  if (tint != null) object.setColorAt(index, color.set(tint));
  object.count = Math.max(object.count, index + 1);
  object.instanceMatrix.needsUpdate = true;
  if (tint != null) object.instanceColor.needsUpdate = true;
}

export function sign(root, w, h, x, y, z, { fill = '#261719', ink = '#ffe8b1', border = '#ba8251', size = 52, aspectCorrect = false } = {}) {
  const { texture, redraw } = canvasTexture(aspectCorrect ? Math.min(3072, Math.round(256 * w / h)) : 768, 256);
  const face = mesh(root, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: texture }), x, y, z, w, h);
  let previous;
  return { face, paint(...lines) {
    if (typeof lines[0] === 'function') {
      const translate = lines[0];
      const refresh = texture.userData.localize = () => this.paint(translate());
      refresh();
      return;
    }
    const key = lines.join('\n');
    if (previous === key) return;
    previous = key;
    redraw((ctx, width, height) => {
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = border;
      ctx.lineWidth = 5;
      ctx.strokeRect(12, 12, width - 24, height - 24);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ink;
      lines.forEach((line, i) => {
        ctx.font = (i === 0 ? 750 : 550) + ' ' + (i === 0 ? size : size * .68) + 'px system-ui, "PingFang SC", sans-serif';
        ctx.fillText(line, width / 2, height * (i + 1) / (lines.length + 1), width - 54);
      });
    });
  } };
}

export function disposeMarket(scene, extra = []) {
  const resources = new Set(extra);
  scene.traverse(object => {
    if (object.isInstancedMesh) resources.add(object);
    if (object.geometry && object.geometry !== cube) resources.add(object.geometry);
    if (object.material) {
      resources.add(object.material);
      for (const value of Object.values(object.material)) if (value?.isTexture) resources.add(value);
    }
  });
  resources.forEach(resource => resource.dispose());
  scene.clear();
}

export function pickMesh(canvas, camera, targets, onHit, onHover) {
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  const controller = new AbortController();
  function pick(e) {
    const rect = canvas.getBoundingClientRect();
    point.set(2 * (e.clientX - rect.left) / rect.width - 1, 1 - 2 * (e.clientY - rect.top) / rect.height);
    ray.setFromCamera(point, camera);
    return ray.intersectObjects(targets(), false)[0];
  }
  canvas.addEventListener('click', e => {
    const hit = pick(e);
    if (hit) onHit(hit);
  }, { signal: controller.signal });
  if (onHover) {
    const options = { signal: controller.signal };
    canvas.addEventListener('pointermove', e => onHover(pick(e)?.object), options);
    canvas.addEventListener('pointerleave', () => onHover(), options);
  }
  return () => controller.abort();
}

export function sparkField(scene, capacity = 1024) {
  const values = {
    position: new THREE.BufferAttribute(new Float32Array(capacity * 3), 3),
    velocity: new THREE.BufferAttribute(new Float32Array(capacity * 3), 3),
    tint: new THREE.BufferAttribute(new Float32Array(capacity * 3), 3),
    born: new THREE.BufferAttribute(new Float32Array(capacity).fill(-10000), 1),
  };
  const geometry = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(values)) geometry.setAttribute(name, attr.setUsage(THREE.DynamicDrawUsage));
  const now = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { now }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 velocity, tint;
      attribute float born;
      uniform float now;
      varying vec3 hue;
      varying float fade;
      void main() {
        float age = now - born;
        fade = step(0., age) * (1. - smoothstep(.15, 1.9, age));
        hue = tint;
        vec3 p = position + velocity * age - vec3(0., .7 * age * age, 0.);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = fade > 0. ? projectionMatrix * mv : vec4(2., 2., 2., 1.);
        gl_PointSize = clamp(260. / -mv.z, 5., 26.);
      }`,
    fragmentShader: `
      varying vec3 hue;
      varying float fade;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float glow = pow(max(0., 1. - r), 2.);
        gl_FragColor = vec4(mix(hue, vec3(1.), glow * .5) * 2., fade * glow);
      }`,
  });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  scene.add(cloud);
  let cursor = 0;
  return {
    emit(p, velocity, hue, at) {
      const i = cursor++ % capacity;
      color.set(hue);
      values.position.setXYZ(i, ...p);
      values.velocity.setXYZ(i, ...velocity);
      values.tint.setXYZ(i, color.r, color.g, color.b);
      values.born.setX(i, at);
      for (const attr of Object.values(values)) attr.needsUpdate = true;
    },
    update(ms) { now.value = ms / 1000; },
    get total() { return cursor; },
  };
}
