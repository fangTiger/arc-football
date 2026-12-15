import * as THREE from 'three';

// 同一批内按几何和发光方式合并；家具的局部旋转在构建时烘到实例矩阵。
const shapes = {
  box: () => new THREE.BoxGeometry(),
  cylinder: () => new THREE.CylinderGeometry(.5, .5, 1, 16),
  ball: () => new THREE.IcosahedronGeometry(.5, 1),
  leaf: () => new THREE.IcosahedronGeometry(.5, 0),
  cone: () => new THREE.ConeGeometry(.5, 1, 8),
  shade: () => new THREE.CylinderGeometry(.31, .5, 1, 14),
  ring: () => new THREE.TorusGeometry(.45, .05, 5, 24),
};

export function parts(root) {
  const batches = new Map();
  const temp = new THREE.Object3D();
  function local(x = 0, y = 0, z = 0, yaw = 0) {
    const parent = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    function put(kind, color, px, py, pz, w, h, d, rz = 0, rx = 0, ry = 0, luminous = false) {
      temp.position.set(px, py, pz);
      temp.rotation.set(rx, ry, rz, 'YXZ');
      temp.scale.set(w, h, d);
      temp.updateMatrix();
      const key = kind + Number(luminous);
      if (!batches.has(key)) batches.set(key, { kind, luminous, entries: [] });
      batches.get(key).entries.push([temp.matrix.clone().premultiply(parent), color]);
    }
    return put;
  }
  function bake() {
    const matte = new THREE.MeshStandardMaterial({ roughness: .84, flatShading: true });
    const materials = new Map([[0, matte]]);
    for (const { kind, luminous, entries } of batches.values()) {
      const key = Number(luminous);
      if (!materials.has(key)) materials.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 2.3, 2.3) }));
      const mesh = new THREE.InstancedMesh(shapes[kind](), materials.get(key), entries.length);
      entries.forEach(([m, color], i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, new THREE.Color(color));
      });
      root.add(mesh);
    }
    batches.clear();
    return materials.get(2);
  }
  return { local, bake };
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
