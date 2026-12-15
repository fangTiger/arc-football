import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const up = new THREE.Vector3(0, 1, 0);

function sculpture() {
  const parts = [];
  function paint(geometry, color) {
    const shape = geometry.index ? geometry.toNonIndexed() : geometry;
    if (shape !== geometry) geometry.dispose();
    const rgb = new THREE.Color(color), values = new Float32Array(shape.getAttribute('position').count * 3);
    for (let i = 0; i < values.length; i += 3) rgb.toArray(values, i);
    shape.setAttribute('color', new THREE.BufferAttribute(values, 3));
    shape.deleteAttribute('uv');
    parts.push(shape);
  }
  return {
    box(w, h, d, x, y, z, color, yaw = 0) {
      paint(new THREE.BoxGeometry(w, h, d).rotateY(yaw).translate(x, y, z), color);
    },
    gem(radius, x, y, z, color, width = 1, height = 1, depth = 1) {
      paint(new THREE.IcosahedronGeometry(radius, 0).scale(width, height, depth).translate(x, y, z), color);
    },
    rod(a, b, base, tip, color, sides = 5) {
      const start = new THREE.Vector3(...a), direction = new THREE.Vector3(...b).sub(start);
      const half = start.clone().addScaledVector(direction, .5);
      const geometry = new THREE.CylinderGeometry(tip, base, direction.length(), sides, 1);
      geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()));
      paint(geometry.translate(half.x, half.y, half.z), color);
    },
    finish() {
      const geometry = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      return geometry;
    },
  };
}

const wood = '#664038', brass = '#ce9b60', burgundy = '#702f43', tan = '#bca580';
const moss = '#315143', fur = '#d2d6cb', candle = '#ffdb9b';

function sleighBody() {
  const shape = sculpture();
  shape.box(13, 2.4, 21, 0, 1.9, -2, wood);
  for (const side of [-1, 1]) {
    const x = side * 6.15;
    shape.box(1.35, 4.6, 20, x, 4.2, -2.5, burgundy);
    shape.box(1.58, .58, 20.4, x, 6.5, -2.7, brass);
    for (const z of [-10, 4]) shape.rod([x, -1.75, z], [x, 1.35, z + 1], .46, .41, brass);
    shape.rod([x, -1.9, -13.6], [x, -1.9, 6.2], .48, .48, brass);
    shape.rod([x, -1.9, 6.2], [x, -.75, 10], .48, .44, brass);
    shape.rod([x, -.75, 10], [x, 1.25, 11.8], .44, .30, brass);
    shape.rod([x, 1.25, 11.8], [x, 3.05, 10.7], .30, .20, brass);
    shape.rod([x, 5.5, 5.5], [side * 3.4, 3.8, 22], .14, .10, tan);
    shape.gem(.95, x, 5, 7.6, candle, .8, 1.22, .84);
  }
  shape.box(12.9, 6.8, 1.35, 0, 5.1, -12, wood);
  shape.box(13.3, .67, 1.65, 0, 8.45, -12, brass);
  shape.gem(4.6, 0, 6.15, -7.6, tan, 1.14, .96, .85);
  shape.gem(1.1, .46, 9.95, -7.5, '#95734f', .72, .63, .7);
  // Father Christmas 的长斗篷、毛边兜帽和灰白长须都用自制低多边形几何。
  shape.rod([0, 3.55, 1.5], [0, 11.1, 1], 4.65, 2.35, moss, 8);
  shape.rod([0, 3.65, 1.5], [0, 4.27, 1.46], 4.73, 4.48, fur, 8);
  shape.gem(3.05, 0, 12.12, 1.15, moss, .86, 1.07, .85);
  shape.rod([0, 12, 2.62], [0, 12, 3.38], 1.89, 1.73, fur, 10);
  shape.gem(1.47, 0, 12.18, 3.55, '#ebbe9e', .94, .98, .67);
  shape.gem(2.22, 0, 10.69, 3.54, fur, .68, 1.11, .61);
  for (const side of [-1, 1]) {
    shape.rod([2.1 * side, 9.62, 1], [4.36 * side, 7.1, 4.05], 1.26, .70, moss);
    shape.gem(.85, 4.5 * side, 7.1, 4.27, burgundy);
  }
  return shape.finish();
}

function reindeer() {
  const shape = sculpture();
  const hide = '#9b7154', dark = '#695041', cream = '#c5a985';
  shape.gem(3.15, 0, 1.6, 0, hide, .68, .83, 1.59);
  shape.rod([0, 2, 2.5], [0, 5.2, 4.25], 1.62, .93, hide, 6);
  shape.gem(1.61, 0, 5.7, 4.8, cream, .72, .71, 1.08);
  shape.gem(1.04, 0, 5.46, 6, dark, .77, .58, .77);
  shape.rod([0, 2.02, -3.65], [0, 3.26, -5.1], .7, .23, cream);
  for (const side of [-1, 1]) {
    const x = side * 1.14;
    shape.rod([x, 1, 2.2], [x * 1.3, -.6, 3.57], .65, .39, hide);
    shape.rod([x * 1.3, -.6, 3.57], [x * 1.46, -.74, 5.3], .39, .28, dark);
    shape.rod([x, .97, -2.35], [x * 1.23, -1.28, -2.32], .7, .36, hide);
    shape.rod([x * 1.23, -1.28, -2.32], [x * 1.52, -1.64, -4.25], .36, .24, dark);
    shape.gem(.77, x / 1.45, 6.37, 4.02, hide, .56, .98, .64);
    shape.rod([x * .58, 6.36, 4.23], [x * 1.75, 8.82, 3.49], .25, .17, cream);
    shape.rod([x * 1.75, 8.82, 3.49], [x * 2.6, 10.16, 2.15], .17, .075, cream);
    shape.rod([x * 1.46, 8.2, 3.7], [x * 1.66, 9.45, 4.95], .16, .06, cream);
    shape.rod([x * 2.15, 9.44, 2.9], [x * 2.76, 10.22, 3.44], .13, .05, cream);
  }
  shape.rod([0, 3.43, 3.56], [0, 4.03, 3.79], 1.09, 1.01, burgundy, 6);
  return shape.finish();
}

function giftBox() {
  const shape = sculpture();
  shape.box(7.9, 6.6, 7.9, 0, 3.3, 0, burgundy);
  shape.box(8.35, 1.2, 8.35, 0, 6.24, 0, '#9b4950');
  shape.box(1.12, 7, 8.42, 0, 3.46, 0, brass);
  shape.box(8.42, 7, 1.12, 0, 3.46, 0, brass);
  shape.rod([0, 6.8, 0], [-1.9, 8.22, .5], .40, .6, brass);
  shape.rod([0, 6.8, 0], [1.9, 8.22, -.5], .40, .6, brass);
  return shape.finish();
}

export function createSleighModels() {
  const body = sleighBody(), deer = reindeer(), gift = giftBox();
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true,
    emissive: '#514030', emissiveIntensity: .36, roughness: .73, metalness: .16, flatShading: true });
  const lanternGeometry = new THREE.IcosahedronGeometry(.63, 0);
  const lanternMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(candle).multiplyScalar(2.4) });
  return {
    team(count) {
      const group = new THREE.Group();
      group.name = 'xmas-flying-sleigh';
      group.add(new THREE.Mesh(body, material));
      const herd = new THREE.InstancedMesh(deer, material, count);
      const leader = new THREE.Mesh(lanternGeometry, lanternMaterial);
      const matrix = new THREE.Matrix4();
      const teamSize = count === 1 ? .72 : 1;
      group.scale.setScalar(teamSize);
      group.add(herd, leader);
      function position(i) {
        const row = Math.floor(i / 2);
        return [count === 1 ? 0 : i % 2 ? 4.2 : -4.2, 0, 23 + row * 14];
      }
      function stride(i, seconds) {
        return Math.sin(seconds * 11 + i * 1.65) * .93;
      }
      return { group, count, rear: -15, front: 29 + Math.floor((count - 1) / 2) * 14,
        update(seconds) {
          for (let i = 0; i < count; i++) {
            const [x, , z] = position(i);
            matrix.makeRotationX(.082 * Math.cos(seconds * 11 + i * 1.65)).setPosition(x, stride(i, seconds), z);
            herd.setMatrixAt(i, matrix);
          }
          herd.instanceMatrix.needsUpdate = true;
          const index = count === 1 ? 0 : count - 2, [x, , z] = position(index);
          leader.position.set(x, stride(index, seconds) + 2.24, z + 4.93);
        },
        namePoint(index, target) {
          const [x, , z] = position(index);
          return group.localToWorld(target.set(x * 1.55, 13.8, z));
        },
        dispose() { herd.dispose(); },
      };
    },
    gift() { return new THREE.Mesh(gift, material); },
    dispose() {
      for (const geometry of [body, deer, gift, lanternGeometry]) geometry.dispose();
      material.dispose();
      lanternMaterial.dispose();
    },
  };
}
