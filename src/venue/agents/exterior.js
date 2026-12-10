import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, cyl, lightPool, neon, panel, prism, signTex, torus } from '../../world/kit.js';
import { entranceSteps, facadeMaterial, frontagePeople } from '../../world/landmark-frontage.js';

function archiveWall(group, metal, trim, brass, front) {
  const columns = 8, rows = 11, count = columns * rows;
  const width = 4.96, rise = 2.84, base = 12.78;
  group.add(box(columns * width + .4, rows * rise + .48, .55, metal, 0, base - .23, front));
  for (let col = 0; col <= columns; col++) {
    group.add(box(.32, rows * rise + .48, .22, trim, (col - columns / 2) * width, base - .23, front + .36));
  }
  for (let row = 0; row <= rows; row++) {
    const y = base + row * rise;
    group.add(box(columns * width, .24, .24, trim, 0, y - .12, front + .38));
    if (row % 2 === 0) group.add(box(columns * width, .062, .09, brass, 0, y + .12, front + .51));
  }

  // 卡片的浅切角落在粗框内部。静态格框参与远景合批，卡片只在近景提交。
  const shape = prism([[-1.53, 0], [1.53, 0], [1.53, .8], [.93, .8], [.65, 1.11], [-1.53, 1.11]], .13);
  const cards = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial(), count);
  const matrix = new THREE.Matrix4();
  const shades = [], tints = [];
  const color = new THREE.Color();
  cards.name = '档案墙';
  cards.raycast = () => {};
  for (let i = 0; i < count; i++) {
    const col = i % columns, row = Math.floor(i / columns);
    cards.setMatrixAt(i, matrix.makeTranslation((col - 3.5) * width, base + row * rise + .69, front + .32));
    const pattern = (i * 7 + row * 3) % 17;
    tints.push(new THREE.Color(pattern < 2 ? '#a8dbd9' : '#ffe4be'));
    shades.push(pattern < 8 ? .28 + pattern * .021 : .048);
    cards.setColorAt(i, color.copy(tints[i]).multiplyScalar(shades[i]));
  }
  cards.instanceColor.setUsage(THREE.DynamicDrawUsage);
  const detail = new THREE.Group();
  detail.add(cards);
  group.add(detail);
  let previousPhase;
  let active = [];
  return {
    detail,
    update(time, reduced) {
      const phase = reduced ? -1 : time / 1.25;
      if (phase === previousPhase) return;
      previousPhase = phase;
      const next = [];
      if (!reduced) {
        const step = Math.floor(phase);
        for (let age = 0; age < 3 && step >= age; age++) {
          const elapsed = phase - step + age;
          next.push([(step - age) * 29 % count, Math.min(1, elapsed * 5) * (1 - elapsed / 3) ** 2]);
        }
      }
      // 只回写亮起和仍在衰减的格子，并标记对应的颜色上传范围。
      const changes = new Map(active.map(([id]) => [id, 0]));
      for (const [id, level] of next) changes.set(id, level);
      for (const [id, level] of changes) {
        cards.setColorAt(id, color.copy(tints[id]).multiplyScalar(shades[id] + level * .72));
        const offset = id * 3;
        if (!cards.instanceColor.updateRanges.some(range => range.start === offset)) {
          cards.instanceColor.addUpdateRange(offset, 3);
        }
      }
      if (changes.size) cards.instanceColor.needsUpdate = true;
      active = next;
    },
  };
}

export function buildAgents(quality) {
  const group = new THREE.Group();
  const stone = facadeMaterial('#4d474a', '#544241', .53);
  const trim = facadeMaterial('#5c5049', '#5b4641', .51);
  const metal = facadeMaterial('#33333b', '#41363a', .54);
  const brass = neon('#cba06c', .73), gold = neon('#ffcc8d', 1.07);
  const glass = neon('#eab37d', .48), warm = neon('#ffd39d', .72);
  group.add(box(51.2, .32, 44, metal, 0, 0, 1.6),
    box(48, 1.36, 30.8, trim, 0, .32, -.4),
    box(45.2, 9.92, 29.2, stone, 0, 1.68, -3.15),
    box(44.4, 33.9, 27.9, stone, 0, 11.6, -2.9),
    box(45.6, .78, 29.1, trim, 0, 45.5, -2.9),
    box(44.6, .44, 28.16, metal, 0, 46.28, -2.9));
  const floors = [12.78, 18.46, 24.14, 29.82, 35.5, 41.18];
  for (const side of [-1, 1]) {
    group.add(box(46.08, .16, .23, gold, 0, 46.01, -2.9 + side * 14.68),
      box(.24, .16, 29.55, gold, side * 22.9, 46.01, -2.9));
    for (const z of [-16.81, 11.08]) {
      group.add(box(1.16, 34.27, 1.1, metal, side * 22.12, 11.55, z),
        box(.16, 34.28, .16, gold, side * 22.76, 11.55, z + Math.sign(z) * .62));
    }
    for (const y of floors) {
      group.add(box(.32, .21, 28.4, brass, side * 22.37, y, -2.9));
    }
    for (const z of [-11.6, -3, 5.6]) {
      group.add(box(.48, 31.62, .46, trim, side * 22.3, 12.4, z - 3.24));
      for (const y of [14.16, 19.84, 25.52, 31.2, 36.88, 42.56]) {
        group.add(box(.43, 1.66, 5.96, metal, side * 22.31, y, z),
          box(.15, .43, 4.91, glass, side * 22.57, y + .79, z));
      }
    }
  }
  for (const side of [-1, 1]) {
    for (const x of [-18.5, -11.6, 11.6, 18.5]) {
      group.add(box(5.68, 7.08, .64, metal, x, 2.25, side === 1 ? 11.61 : -17.79),
        box(4.64, 5.98, .15, glass, x, 2.76, side === 1 ? 11.99 : -18.16),
        box(.20, 6.1, .18, trim, x, 2.76, side === 1 ? 12.11 : -18.23));
    }
  }
  for (const y of floors) {
    group.add(box(44.6, .16, .23, brass, 0, y, -16.92));
  }
  const archive = archiveWall(group, metal, trim, brass, 11.18);

  // 两层高门厅从幕墙前凸，深框和横梁将暖玻璃分成上下两层。
  entranceSteps(group, trim, brass, 17.6, 23.4, 12.6);
  group.add(box(15.3, 9.39, 2.7, metal, 0, 1.68, 12.43),
    box(14.09, 8.77, .31, glass, 0, 1.92, 13.93),
    box(8.57, 3.92, .36, warm, 0, 2.08, 14.17),
    box(14.58, .37, .36, metal, 0, 6.34, 14.15),
    box(16.3, .81, 5.9, metal, 0, 10.99, 15.16),
    box(15.32, 1.68, .48, metal, 0, 11.47, 18.1),
    box(16.44, .16, .22, gold, 0, 11.27, 18.19),
    box(15.65, .11, .25, warm, 0, 10.89, 16.86));
  for (const x of [-7.2, -4.29, -2.15, 0, 2.15, 4.29, 7.2]) {
    group.add(box(.25, 9.21, .47, trim, x, 1.82, 14.2));
  }
  const title = panel(signTex([{ text: () => t('cityPlace_agents'), color: '#ffe2b2' }],
    { w: 512, h: 112, font: '700 70px system-ui,sans-serif', bg: '#282125', border: '#bb915d', glow: 0 }),
  14.3, 1.55, 1.05);
  title.position.set(0, 12.31, 18.35);
  const pool = lightPool('#ffd0a1', 10.4, 1.04);
  pool.position.set(0, 1.70, 16.54);
  pool.raycast = () => {};
  group.add(title, pool);

  // 实体压顶、环灯和天线全部参与合批，顶部信标用暖白小灯。
  const crownZ = -2.5;
  group.add(cyl(4.62, 5.04, .6, metal, 0, 46.72, crownZ, 20),
    cyl(4.24, 4.24, .27, trim, 0, 47.32, crownZ, 20),
    cyl(.17, .36, 8.32, trim, 0, 47.59, crownZ, 10),
    cyl(.27, .36, .68, neon('#fff1d5', 1.36), 0, 55.86, crownZ, 10));
  const ring = new THREE.Mesh(torus(4.25, .23, 6, 30), gold);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 47.78, crownZ);
  group.add(ring);
  for (const side of [-1, 1]) {
    const brace = box(.21, 2.35, .3, trim, side * 1.61, 48.11, crownZ);
    brace.rotation.z = side * .86;
    group.add(brace, box(.21, .22, 5.5, brass, side * 4.51, 46.92, crownZ));
  }
  const crowd = quality !== 'low' && frontagePeople(group, [
    { x: -5.5, y: .66, z: 22.75, yaw: .52, stride: .2, coat: '#595c70', skin: '#ba8a73' },
    { x: 6.4, y: 1.34, z: 21.2, yaw: -.68, stride: .24, coat: '#65636e', skin: '#ad775e' },
  ]);
  return {
    group, anchor: new THREE.Vector3(0, 28, 3), hub: new THREE.Vector3(0, 7, 18),
    update(time, { reduced } = {}) {
      if (!archive.detail.parent.visible) return;
      archive.update(time, reduced);
      if (crowd) crowd.update(reduced ? 0 : time);
    },
  };
}
