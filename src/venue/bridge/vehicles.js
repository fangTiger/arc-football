import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { headlightMatrix, lightDecals } from './lighting.js';

const models = {
  truck: { width: 2.15, length: 9, height: 2.3, color: '#75abc9', windows: '#264957' },
  sports: { width: 1.95, length: 4.5, height: .92, color: '#f96d36', windows: '#222d3e' },
  van: { width: 2.24, length: 6, height: 2.65, color: '#cba66d', windows: '#192935' },
};

function part(parts, color, x, y, z, w, h, d, shape, wheelSegments = 14) {
  const source = shape === 'wheel' ? new THREE.CylinderGeometry(h / 2, h / 2, w, wheelSegments).rotateZ(Math.PI / 2)
    : shape === 'body' ? new RoundedBoxGeometry(w, h, d, 1, Math.min(.17, h / 5))
    : new THREE.BoxGeometry(w, h, d);
  const geo = source.index ? source.toNonIndexed() : source;
  if (source !== geo) source.dispose();
  geo.translate(x, y, z);
  const c = new THREE.Color(color);
  const colors = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  parts.push(geo);
}

function model(kind, detail, wheelSegments) {
  const { width: w, length: l, height: h, color, windows } = models[kind];
  const parts = [], front = l * .30, sports = kind === 'sports', van = kind === 'van';
  const body = detail ? 'body' : undefined;
  const windowY = sports ? .94 : van ? 1.72 : 1.91;
  const cabZ = sports ? -.22 : front;
  const cabLength = sports ? 2.1 : l * .36;
  part(parts, '#242c31', 0, .40, 0, w * .90, .29, l * .98, body);
  part(parts, color, 0, .67, 0, w, sports ? .48 : .64, l, body);
  part(parts, color, 0, windowY - .12, cabZ, w * .90, sports ? .47 : 1.23, cabLength, body);
  part(parts, windows, 0, windowY, cabZ + cabLength * .48, w * .76, sports ? .29 : .52, .071, body);
  part(parts, color, 0, sports ? 1.18 : windowY + .44, cabZ, w * .92, .13, cabLength * .94, body);
  for (const side of [-1, 1]) {
    part(parts, windows, side * w * .449, windowY, cabZ, .055, sports ? .29 : .55, cabLength * .75, body);
    if (detail) {
      part(parts, color, side * w * .47, windowY - .31, cabZ + .15, .055, .052, .31);
      part(parts, '#26343b', side * w * .54, windowY - .14, cabZ + cabLength * .39, .23, .15, .31, body);
    }
  }
  if (!sports) {
    const boxZ = -l * .188;
    if (van || !detail) {
      part(parts, van ? '#80785e' : '#426b79', 0, h * .60 + .18, boxZ, w * .97, h * .70, l * .60, body);
    } else {
      part(parts, '#455965', 0, .96, boxZ, w * .99, .21, l * .60, body);
      part(parts, '#567585', 0, 1.23, boxZ - l * .29, w * .95, .44, .13, body);
      part(parts, '#567585', 0, 1.40, boxZ + l * .29, w * .95, .74, .14, body);
    }
    if (detail) for (const side of [-1, 1]) {
      part(parts, van ? '#bda476' : '#88a2a9', side * w * .49, 1.00, boxZ, .035, .09, l * .56);
      const ribs = van ? 3 : 12;
      if (!van) part(parts, '#486471', side * w * .48, 1.23, boxZ, .10, .43, l * .58, body);
      for (let rib = 0; rib < ribs; rib++) part(parts, van ? '#5b574c' : '#73909e', side * w * .49,
        van ? h * .62 + .23 : 1.23, boxZ + (rib / (ribs - 1) - .5) * l * .55, .032, van ? h * .59 : .39, .042);
    }
  }
  part(parts, '#191e23', 0, .59, l * .498, w * .57, .23, .071, body);
  part(parts, '#313b3e', 0, .49, -l * .498, w * .89, .18, .10, body);
  for (const side of [-1, 1]) {
    part(parts, new THREE.Color(4, 4, 3.4), side * w * .36, .73, l * .507, .34, .12, .062);
    part(parts, new THREE.Color(3.8, .033, .02), side * w * .39, .73, -l * .507, sports ? .43 : .20, .14, .062);
    if (detail) for (const axle of kind === 'truck' ? [-.36, -.24, .34] : [-.32, .32]) {
      const diameter = sports ? .66 : .89;
      part(parts, '#111619', side * w * .438, diameter * .49, axle * l, .31, diameter, diameter, 'wheel', wheelSegments);
      part(parts, '#606e73', side * w * .438 + side * .166, diameter * .49, axle * l, .038, diameter * .58, 0, 'wheel', wheelSegments);
    }
  }
  const geometry = mergeGeometries(parts);
  parts.forEach(geo => geo.dispose());
  return geometry;
}

// 车头沿 +Z。拾取只测试车身实例，箱子共享一个额外批次。
export function createVehicleMeshes(scene, limit, { detail = false, headlightProjections = false, backgroundCars = 0 } = {}) {
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .52, metalness: .20 });
  paint.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance += max(diffuseColor.rgb - 1.0, 0.0);');
  };
  function batch(geometry, material, capacity) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  }
  // 桥景一次可显示 40 辆交易车，远景的轮胎使用较少分段。
  const wheelSegments = headlightProjections ? 8 : 14;
  const bodies = Object.fromEntries(Object.keys(models)
    .map(kind => [kind, batch(model(kind, detail, wheelSegments), paint, limit)]));
  // 写实层据此换上车模；车身颜色与原来相同
  for (const [kind, mesh] of Object.entries(bodies)) mesh.userData.vehicle = { kind, color: models[kind].color };
  const cargo = detail && batch(new THREE.BoxGeometry(.60, .39, .55),
    new THREE.MeshStandardMaterial({ color: '#e3ad63', roughness: .75 }), limit * 8);
  const lights = detail && lightDecals(scene, limit * (headlightProjections ? 2 : 4));
  const headlights = headlightProjections ? lightDecals(scene, limit + backgroundCars) : null;
  function addHeadlight(x, z, yaw, length, width, scale) {
    headlights?.addMatrix(headlightMatrix(x, z, yaw, length, width, scale), '#e7d9b9', .15);
  }
  const actor = new THREE.Object3D();
  const links = new Map();
  return {
    begin() {
      for (const mesh of Object.values(bodies)) { mesh.count = 0; links.set(mesh, []); }
      if (cargo) cargo.count = 0;
      if (lights) lights.begin();
      headlights?.begin();
    },
    addHeadlight,
    headlightCount: () => headlights?.count ?? 0,
    add(entry, x, y, z, yaw, scale = 1) {
      const { action } = entry, mesh = bodies[action.vehicle];
      actor.position.set(x, y, z);
      actor.rotation.y = yaw;
      actor.scale.setScalar(scale);
      actor.updateMatrix();
      mesh.setMatrixAt(mesh.count++, actor.matrix);
      links.get(mesh).push(action);
      const { length, width } = models[action.vehicle];
      addHeadlight(x, z, yaw, length, width, scale);
      if (lights) {
        const fwdX = Math.sin(yaw), fwdZ = Math.cos(yaw);
        const front = length / 2 + 2.6, tail = -length / 2 - 1.9;
        for (const side of [-1, 1]) {
          const dx = side * width * .36 * fwdZ, dz = -side * width * .36 * fwdX;
          if (!headlights) {
            lights.add(x + dx + front * fwdX, .039, z + dz + front * fwdZ, 1.6, 7.5, yaw, '#e4e0cb', .53);
          }
          lights.add(x + dx + tail * fwdX, .040, z + dz + tail * fwdZ, .49, 5.7, yaw, '#f0160b', .66);
        }
      }
      // 跑车和运钞车的货物在封闭车厢内，只有敞货台的车能看见箱子。
      if (cargo && action.vehicle === 'truck') for (let i = 0; i < action.boxes; i++) {
        const across = i % 2 ? .38 : -.38;
        const back = -3.52 + Math.floor(i / 2) * .70;
        actor.position.set(x + across * Math.cos(yaw) + back * Math.sin(yaw),
          y + 1.26,
          z - across * Math.sin(yaw) + back * Math.cos(yaw));
        actor.updateMatrix();
        cargo.setMatrixAt(cargo.count++, actor.matrix);
      }
    },
    end() {
      if (lights) lights.end();
      headlights?.end();
      for (const mesh of [...Object.values(bodies), cargo].filter(Boolean)) {
        if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
      }
    },
    targets() { return Object.values(bodies).filter(mesh => mesh.count > 0); },
    action(hit) { return links.get(hit.object)?.[hit.instanceId]; },
  };
}
