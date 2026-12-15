import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lightPoints } from '../../world/atmos.js';
import { hullGeometry } from '../../world/kit.js';
import { PORT, smooth } from '../../world/world.js';

export const FLEET_LIMIT = 30;

// 北岸航线和港区货轮之间预留航道，转弯处避开两条现有渡轮航线。
const routeCenterX = (PORT.x0 + PORT.x1) / 2;
const routeStart = PORT.z0 - 108;
const marks = [
  [routeCenterX + 72, routeStart], [PORT.x1 - 55, routeStart - 10],
  [PORT.x1 + 41, routeStart - 108], [PORT.x1 - 75, routeStart - 234],
  [routeCenterX - 44, routeStart - 251], [PORT.x0 + 85, routeStart - 209],
  [PORT.x0 + 5, routeStart - 105], [PORT.x0 + 107, routeStart - 9],
];
const route = smooth([marks.at(-1), ...marks, ...marks.slice(0, 2)], 8);
const first = route.findIndex(([x, z]) => x === marks[0][0] && z === marks[0][1]);
const end = route.findLastIndex(([x, z]) => x === marks[0][0] && z === marks[0][1]);
const points = route.slice(first, end + 1);
const distances = [0];
for (let i = 1; i < points.length; i++) {
  distances.push(distances[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
}

export function sailAt(distance, position, tangent) {
  const along = THREE.MathUtils.euclideanModulo(distance, distances.at(-1));
  const next = distances.findIndex(value => value > along);
  const [x, z] = points[next - 1], [tx, tz] = points[next];
  const span = distances[next] - distances[next - 1];
  const u = (along - distances[next - 1]) / span;
  position.set(x + (tx - x) * u, 0, z + (tz - z) * u);
  tangent.set((tx - x) / span, 0, (tz - z) / span);
}

function coloredGeometry(source, tint) {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (geometry !== source) source.dispose();
  const color = new THREE.Color(tint), count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) color.toArray(colors, index * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

function boatGeometry() {
  const hull = (width, depth, y) => hullGeometry(24, width, depth).rotateX(-Math.PI / 2).translate(0, y, 0);
  const box = (x, y, z, w, h, d) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const parts = [
    [hull(4.4, 3.2, -.7), '#273b4c'],
    [hull(4.45, .38, 2.25), '#9a745b'],
    [box(-2.1, 3.95, 0, 7.5, 2.7, 5.5), '#c4b7a0'],
    [box(-2.15, 4.6, 0, 7.55, .84, 5.55), '#5e8290'],
    [box(-2.4, 5.46, 0, 8.6, .58, 6.15), '#40535b'],
    [box(-1.1, 7.36, 0, .42, 3.8, .42), '#9a826b'],
    [box(-1.1, 8.23, 0, .32, .3, 4.7), '#9a826b'],
  ].map(([part, color]) => coloredGeometry(part, color));
  const result = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return result;
}

const warm = '#ffe3b0';
const tones = { blue: '#8fd3ff', gold: '#ffc979', white: '#eaf2ff' };
const bulbs = [];
for (const side of [-1, 1]) {
  for (let i = 0; i < 7; i++) bulbs.push([-9.7 + i * 2.8, 2.92, side * 4.11, i % 3 === 0, 3.3]);
  for (let i = 0; i < 6; i++) {
    const t = i / 6;
    bulbs.push([9 - 10.1 * t, 3.4 + t * t * 5.75, side * (.42 + t * 1.18), i % 3 === 2, 3.1]);
  }
}
bulbs.push([-1.1, 9.43, 0, true, 4.2]);

export function createBoatMeshes() {
  const geometry = boatGeometry();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .65, metalness: .12,
    emissive: '#384353', emissiveIntensity: .74 });
  const boats = new THREE.InstancedMesh(geometry, material, FLEET_LIMIT);
  boats.name = 'xmas-parade-boats';
  boats.count = 0;
  boats.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  boats.frustumCulled = false;

  const lights = lightPoints(new Float32Array(FLEET_LIMIT * bulbs.length * 7), { minPx: 1, maxPx: 9, twinkle: .015 });
  lights.name = 'xmas-parade-lights';
  lights.geometry.setDrawRange(0, 0);
  const lamps = lights.geometry.attributes;
  lamps.position.setUsage(THREE.DynamicDrawUsage);
  lamps.color.setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.Color(), transform = new THREE.Object3D(), onDeck = new THREE.Vector3();
  for (let i = 0; i < lamps.size.count; i++) lamps.size.setX(i, bulbs[i % bulbs.length][4]);

  function paint(rows, now) {
    rows.forEach(({ position, tangent, color: tone }, index) => {
      transform.position.copy(position);
      transform.rotation.set(.017 * Math.sin(now / 560 + index), -Math.atan2(tangent.z, tangent.x),
        .023 * Math.sin(now / 850 + index));
      transform.updateMatrix();
      boats.setMatrixAt(index, transform.matrix);
      for (let lamp = 0; lamp < bulbs.length; lamp++) {
        const [x, y, z, isWarm] = bulbs[lamp];
        const slot = index * bulbs.length + lamp;
        onDeck.set(x, y, z).applyMatrix4(transform.matrix);
        color.set(isWarm ? warm : tones[tone]).multiplyScalar(isWarm ? 1.46 : 1.72);
        lamps.position.setXYZ(slot, onDeck.x, onDeck.y, onDeck.z);
        lamps.color.setXYZ(slot, color.r, color.g, color.b);
      }
    });
    boats.count = rows.length;
    lights.geometry.setDrawRange(0, rows.length * bulbs.length);
    lights.material.uniforms.uTime.value = now / 1000;
    if (!rows.length) return;
    boats.instanceMatrix.needsUpdate = true;
    lamps.position.needsUpdate = lamps.color.needsUpdate = true;
  }

  return {
    boats, lights, paint,
    dispose() {
      boats.removeFromParent();
      lights.removeFromParent();
      boats.dispose();
      geometry.dispose();
      material.dispose();
      lights.geometry.dispose();
      lights.material.dispose();
    },
  };
}

export function cargoFestoon(masts) {
  const color = new THREE.Color(), data = [], line = [], point = new THREE.Vector3();
  const jewels = [warm, '#bf6977', '#82b4b3', '#ffc979'];
  const spacing = 4.3;
  for (const [aft, fore] of masts) {
    const distance = aft.distanceTo(fore);
    const count = Math.ceil(distance / spacing);
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      point.copy(aft).lerp(fore, t);
      point.y -= Math.min(5.2, distance * .025) * 4 * t * (1 - t);
      if (i > 0) line.push(...data.slice(-7, -4), point.x, point.y, point.z);
      color.set(jewels[i % jewels.length]).multiplyScalar(i % 4 === 0 ? 1.5 : 1.13);
      data.push(point.x, point.y, point.z, color.r, color.g, color.b, i % 4 === 0 ? 5.25 : 3.5);
    }
  }
  const lights = lightPoints(data, { minPx: 1, maxPx: 9, twinkle: .015 });
  lights.name = 'xmas-cargo-mast-lights';
  const cable = new THREE.LineSegments(new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(line, 3)),
  new THREE.LineBasicMaterial({ color: '#685551', transparent: true, opacity: .38 }));
  cable.name = 'xmas-cargo-mast-cables';
  return { lights, cable, dispose() {
    for (const mesh of [lights, cable]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  } };
}
