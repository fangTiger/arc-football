import * as THREE from 'three';
import { box, prism } from './kit.js';

export function facadeMaterial(color, fill, intensity = .48) {
  return new THREE.MeshStandardMaterial({ color, roughness: .65, emissive: fill, emissiveIntensity: intensity });
}

// 拱窗按相同轮廓逐层退进，让窗框、窗光和玻璃后陈列各有进深。
export function archFace(x, y, z, width, height, spring, material, depth = .16) {
  const half = width / 2;
  const profile = [[-half, 0], [half, 0]];
  for (let i = 0; i <= 20; i++) {
    const a = i * Math.PI / 20;
    profile.push([half * Math.cos(a), spring + (height - spring) * Math.sin(a)]);
  }
  const mesh = new THREE.Mesh(prism(profile, depth), material);
  mesh.position.set(x, y, z);
  return mesh;
}

export function entranceSteps(group, stone, edge, width, front, back) {
  for (let i = 0; i < 4; i++) {
    const nose = front - i * 1.06;
    const bottom = .32 + i * .34;
    const tread = width - i * 1.12;
    group.add(box(tread, .34, nose - back, stone, 0, bottom, (nose + back) / 2),
      box(tread - .4, .055, .14, edge, 0, bottom + .265, nose + .02));
  }
}

// 人物共用一批实例。装饰人群参与近景 LOD，拾取交给建筑与铺地。
export function frontagePeople(group, people) {
  const detail = new THREE.Group();
  detail.userData.exteriorDetail = true;
  const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), people.length * 4);
  batch.raycast = () => {};
  batch.userData.crowd = { bodies: [batch], people: () => people };
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  const parts = [
    [0, 1.22, .64, .91, .36],
    [0, 1.88, .36, .39, .33],
    [-.17, .38, .22, .77, .29],
    [.17, .38, .22, .77, .29],
  ];
  for (const [i, { coat, skin }] of people.entries()) {
    for (const [j, tint] of [coat, skin, '#292936', '#292936'].entries()) {
      batch.setColorAt(i * 4 + j, color.set(tint));
    }
  }
  let previous;
  function update(time) {
    if (time === previous) return;
    previous = time;
    for (const [i, { x, y, z, yaw, stride = 0 }] of people.entries()) {
      const phase = time * 1.15 + i;
      const along = Math.sin(phase * .53) * stride;
      for (const [j, [dx, dy, w, h, d]] of parts.entries()) {
        pose.position.set(x + dx * Math.cos(yaw) + along, y + dy,
          z - dx * Math.sin(yaw) + (j > 1 ? Math.sin(phase * 3) * stride * .12 * Math.sign(dx) : 0));
        pose.rotation.y = yaw;
        pose.scale.set(w, h, d);
        pose.updateMatrix();
        batch.setMatrixAt(i * 4 + j, pose.matrix);
      }
    }
    batch.instanceMatrix.needsUpdate = true;
  }
  batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  detail.add(batch);
  group.add(detail);
  update(0);
  // 包围球计入队列中的小幅移动。
  batch.computeBoundingSphere();
  batch.boundingSphere.radius += Math.max(...people.map(p => p.stride ?? 0));
  return { update };
}
