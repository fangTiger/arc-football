// 共享工具：画布贴图、霓虹材质、程序化窗户立面、静态合批
import * as THREE from 'three';
import { staticNeon } from './static-batch.js';
export { bake, keepsExteriorDetail } from './static-batch.js';

export const C = {
  teal: '#2fb7a8', orange: '#f08a24', cyan: '#7fe3ff', gold: '#ffd166', euro: '#3d7bff',
  finance: '#e8b04a', harbor: '#3fa9f5', market: '#e0559b', lantern: '#ffcf6b', civic: '#7fd6a0',
};
export function rng(seed = 1) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export function tex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

/** 发光材质：颜色乘以强度（>1 才会被泛光拾取） */
const neonCache = new Map();
export function neon(color, k = 2.2, opts = {}) {
  const key = color + k + JSON.stringify(opts);
  if (!neonCache.has(key)) {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), ...opts });
    if (Object.keys(opts).length === 0) staticNeon.add(material);
    neonCache.set(key, material);
  }
  return neonCache.get(key);
}
export const lineNeon = (color, k = 2.4, opacity = 1) => new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: opacity < 1, opacity });

/** 文字/标牌贴图 */
export function signTex(lines, { w = 1024, h = 256, bg = 'rgba(6,10,20,.92)', border = '#7fe3ff', font = '700 120px -apple-system,"PingFang SC",sans-serif', glow = 18, align = 'center' } = {}) {
  const [c, g] = canvas(w, h);
  const texture = tex(c);
  const L = (Array.isArray(lines) ? lines : [lines]).map(line => typeof line === 'string' ? { text: line } : line);
  function paint() {
    g.clearRect(0, 0, w, h);
    g.shadowBlur = 0;
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    if (border) { g.strokeStyle = border; g.lineWidth = h * 0.04; g.shadowColor = border; g.shadowBlur = glow; g.strokeRect(h * .05, h * .05, w - h * .1, h - h * .1); }
    L.forEach((o, i) => {
      g.font = o.font || font; g.fillStyle = o.color || '#f2f5fb'; g.textAlign = o.align || align; g.textBaseline = 'middle';
      g.shadowColor = o.glow || o.color || '#ffffff'; g.shadowBlur = o.blur ?? glow;
      const text = typeof o.text === 'function' ? o.text() : o.text;
      if (text) g.fillText(text, o.x ?? (align === 'center' ? w / 2 : h * .25), o.y ?? (h * (i + 1) / (L.length + 1)), w - h * .2);
    });
    texture.needsUpdate = true;
  }
  paint();
  if (L.some(line => typeof line.text === 'function')) texture.userData.localize = paint;
  return texture;
}

export function panel(t, w, h, k = 1.3) {
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color().setScalar(k), transparent: true }));
  sign.userData.sign = k;
  sign.userData.dynamic = true;
  return sign;
}

/** 径向光斑（地面光池、灯笼、烟花粒子） */
let glowT;
export function glowTex() {
  if (glowT) return glowT;
  const [c, g] = canvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return (glowT = tex(c, false));
}

/** 在一次绘制中提交一组静态光晕。每张贴图仍面向相机，并按世界尺寸透视缩放。 */
export function glowBillboards(lights) {
  const material = new THREE.MeshBasicMaterial({
    map: glowTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
      mat3 basis = mat3(modelMatrix * instanceMatrix);
      mvPosition.xy += position.xy * vec2(length(basis[0]), length(basis[1]));
      gl_Position = projectionMatrix * mvPosition;
    `);
  };
  const batch = new THREE.InstancedMesh(new THREE.PlaneGeometry(), material, lights.length);
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  lights.forEach(([tint, size, x, y, z, strength], i) => {
    batch.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x, y, z));
    batch.setColorAt(i, color.set(tint).multiplyScalar(strength));
  });
  return batch;
}

/** 地面光池：加色混合的贴地圆片，模拟场所灯光洒在地面 */
export function lightPool(color, r, k = 0.9) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color(color).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.15; m.renderOrder = 1; m.userData.dynamic = true; m.userData.groundGlow = true; return m;
}

/** 便捷构件 */
export function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); return m; }
export function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 16) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y + h / 2, z); return m; }
export function boxOutline(w, h, d) {
  const corners = [];
  for (const x of [-w / 2, w / 2]) for (const y of [-h / 2, h / 2]) for (const z of [-d / 2, d / 2]) corners.push([x, y, z]);
  const positions = [];
  for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) positions.push(...corners[i], ...corners[i | bit]);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
}

export function torus(radius, thickness, sides, segments) {
  const profile = Array.from({ length: sides + 1 }, (_, i) => {
    const angle = 2 * Math.PI * i / sides;
    return new THREE.Vector2(radius + thickness * Math.cos(angle), thickness * Math.sin(angle));
  });
  return new THREE.LatheGeometry(profile.reverse(), segments).rotateX(Math.PI / 2);
}

export function disk(radius, segments) {
  const positions = [0, 0, 0], indices = [];
  for (let i = 0; i < segments; i++) {
    const angle = i * 2 * Math.PI / segments;
    positions.push(radius * Math.cos(angle), radius * Math.sin(angle), 0);
    indices.push(0, i + 1, (i + 1) % segments + 1);
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)).setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}


// 凸多边形外壳用于船体和三角檐口。逐面法线保留船舷折线。
export function prism(profile, depth) {
  const vertices = [];
  const point = (i, z) => [...profile[i], z];
  const face = (...points) => vertices.push(...points.flat());
  for (let i = 1; i < profile.length - 1; i++) {
    face(point(0, 0), point(i + 1, 0), point(i, 0));
    face(point(0, depth), point(i, depth), point(i + 1, depth));
  }
  for (let i = 0; i < profile.length; i++) {
    const j = (i + 1) % profile.length;
    face(point(i, 0), point(j, 0), point(j, depth));
    face(point(i, 0), point(j, depth), point(i, depth));
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vertices.length / 3 * 2), 2));
  return geometry;
}

export function hullGeometry(length, halfWidth, depth) {
  const stern = -length / 2, bow = -stern, shoulder = bow - Math.max(10, length * .12);
  return prism([[stern, -halfWidth], [shoulder, -halfWidth], [bow - 2, -halfWidth * .42],
    [bow, 0], [bow - 2, halfWidth * .42], [shoulder, halfWidth], [stern, halfWidth]], depth);
}
