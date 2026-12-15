import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const shapes = {
  box: () => new THREE.BoxGeometry(),
  cylinder: () => new THREE.CylinderGeometry(.5, .5, 1, 16),
  ironRod: () => new THREE.CylinderGeometry(.5, .5, 1, 12),
  ball: () => new THREE.SphereGeometry(.5, 14, 10),
  leaf: () => new THREE.IcosahedronGeometry(.5, 0),
  cone: () => new THREE.ConeGeometry(.5, 1, 8),
  shade: () => new THREE.CylinderGeometry(.31, .5, 1, 14),
  ring: () => new THREE.TorusGeometry(.45, .05, 5, 24),
  lathe: () => new THREE.LatheGeometry([
    [0, -.5], [.32, -.5], [.40, -.486], [.41, -.454], [.30, -.434], [.30, -.33], [.24, -.309],
    [.17, -.16], [.205, .048], [.25, .12], [.41, .168], [.48, .239], [.46, .29],
    [.36, .32], [.29, .335], [.40, .405], [.45, .48], [0, .5],
  ].map(([x, y]) => new THREE.Vector2(x,y)), 24),
};

export function roundedBox(w, h, d, radius = .011, puff = 0) {
  const geometry = new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, Math.min(w, h, d) * .44));
  if (!puff) return geometry;
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const bump = (1 - (uv.getX(i) * 2 - 1) ** 2) * (1 - (uv.getY(i) * 2 - 1) ** 2) * puff;
    position.setXYZ(i, position.getX(i) + normal.getX(i) * bump, position.getY(i) + normal.getY(i) * bump,
      position.getZ(i) + normal.getZ(i) * bump);
  }
  return geometry;
}

// 同一批的实例共用几何和材质，圆角家具等静态网格按材质合并。
export function parts(root, shared, { castShadow = !!shared, receiveShadow = !!shared } = {}) {
  const batches = new Map(), shaped = new Map(), materials = new Map();
  const temp = new THREE.Object3D();
  const tint = new THREE.Color();
  function choose(kind, box = false) {
    const key = kind + (box ? '-box' : '');
    if (!materials.has(key)) {
      const material = shared?.get(kind, box) ?? (kind === 'glow'
        ? new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.1, 1.65) })
        : new THREE.MeshStandardMaterial(kind === 'shade'
          ? { color: 0xcbbb9c, emissive: 0xffc98a, emissiveIntensity: 1.6, side: THREE.DoubleSide }
          : { roughness: .84 }));
      materials.set(key, material);
    }
    return materials.get(key);
  }

  function custom(geometry, kind, matrix, color = 0xffffff) {
    if (matrix) geometry.applyMatrix4(matrix);
    let merged = geometry.index ? geometry.toNonIndexed() : geometry;
    if (geometry !== merged) geometry.dispose();
    tint.set(color);
    const colors = new Float32Array(merged.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    merged.clearGroups();
    if (!shaped.has(kind)) shaped.set(kind, []);
    shaped.get(kind).push(merged);
  }

  function local(x = 0, y = 0, z = 0, yaw = 0) {
    const parent = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    function put(kind, color, px, py, pz, w, h, d, rz = 0, rx = 0, ry = 0, finish = false) {
      temp.position.set(px, py, pz);
      temp.rotation.set(rx, ry, rz, 'YXZ');
      const surface = typeof finish === 'string' ? finish : finish === 2 ? 'shade' : finish ? 'glow' : 'matte';
      if (['rounded', 'cushion', 'book', 'parcel'].includes(kind)) {
        temp.scale.setScalar(1);
        temp.updateMatrix();
        const radius = { cushion: .083, book: .003, parcel: .006 }[kind] || .011;
        custom(roundedBox(w, h, d, radius, kind === 'cushion' ? .018 : 0), surface,
          temp.matrix.premultiply(parent), color);
        return;
      }
      temp.scale.set(w, h, d);
      temp.updateMatrix();
      const key = kind + '-' + surface;
      if (!batches.has(key)) batches.set(key, { kind, surface, entries: [] });
      batches.get(key).entries.push([temp.matrix.clone().premultiply(parent), color]);
    }
    put.matrix = parent;
    return put;
  }

  function shadows(mesh, surface) {
    mesh.castShadow = castShadow && !['floor', 'wallpaper', 'paint', 'plaster', 'glow', 'shade'].includes(surface);
    mesh.receiveShadow = receiveShadow;
    root.add(mesh);
  }

  function bake() {
    for (const { kind, surface, entries } of batches.values()) {
      const mesh = new THREE.InstancedMesh(shapes[kind](), choose(surface, kind === 'box'), entries.length);
      entries.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, tint.set(color));
      });
      shadows(mesh, surface);
    }
    for (const [kind, geometries] of shaped) {
      const surface = choose(kind);
      // 顶点色需要独立的材质缓存；实例批次仍使用自身的 instanceColor。
      const material = surface.clone();
      material.onBeforeCompile = surface.onBeforeCompile;
      material.customProgramCacheKey = surface.customProgramCacheKey;
      material.vertexColors = true;
      if (shared && ['floor', 'brass', 'glass'].includes(kind)) {
        shared.onEnvironment(map => { material.envMap = map; material.needsUpdate = true; });
      }
      const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries);
      if (geometries.length > 1) for (const geometry of geometries) geometry.dispose();
      shadows(new THREE.Mesh(merged, material), kind);
      if (!shared && !batchesHasMaterial(kind)) surface.dispose();
    }
    batches.clear();
    shaped.clear();
    return materials.get('shade');
  }

  function batchesHasMaterial(surface) {
    return [...batches.values()].some(batch => batch.surface === surface && batch.kind !== 'box');
  }

  return { root, shared, local, custom, bake };
}

export function radialTexture() {
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const r = Math.hypot(i % size - 31.5, Math.floor(i / size) - 31.5) / 32;
    data.set([255, 255, 255, 255 * Math.max(0, 1 - r * r) ** 3], i * 4);
  }
  const map = new THREE.DataTexture(data, size, size);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function plane(parent, map, x, y, z, width, height, options) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map, ...options }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
