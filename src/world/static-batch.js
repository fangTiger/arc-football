import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** 单位立方体去掉底面（−y 面是 index 的第 18–23 位） */
export function openBox() { const g = new THREE.BoxGeometry(1, 1, 1), a = g.index.array; g.setIndex([...a.slice(0, 18), ...a.slice(24)]); g.clearGroups(); return g; }

export const staticNeon = new WeakSet();

export function keepsExteriorDetail({ userData }) {
  return userData.groundGlow || userData.bigGlow || userData.lodKeep;
}

/** 静态合批：按材质合并，场所的纯色霓虹用顶点色保留各自的亮度。 */
export function bake(group, neonMaterial) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map(), drop = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.dynamic || o.userData.sign || keepsExteriorDetail(o) ||
        !o.visible || Array.isArray(o.material)) return;
    for (let p = o.parent; p && p !== group; p = p.parent) {
      if (p.userData.dynamic || keepsExteriorDetail(p) || !p.visible) return;
    }
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    let material = o.material;
    if (neonMaterial && staticNeon.has(material)) {
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) material.color.toArray(colors, i);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      material = neonMaterial;
    }
    if (!buckets.has(material)) buckets.set(material, []);
    buckets.get(material).push(g); drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  for (const [mat, geos] of buckets) {
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.userData.baked = true;
    group.add(m);
    for (const geometry of geos) geometry.dispose();
  }
  return group;
}

