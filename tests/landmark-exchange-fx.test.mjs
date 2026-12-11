import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Group, MeshBasicMaterial, Ray, Scene, Vector3 } from 'three';
import { buildExchange } from '../src/venue/exchange/exterior.js';
import { BUILDERS } from '../src/world/places.js';
import { bake } from '../src/world/kit.js';
import { createVenueLod } from '../src/world/lod.js';
import { createScreens } from '../src/venue/exchange/screens.js';
import { exchangeInitial } from '../src/venue/exchange/rules.js';
import { buildFinance, FIN_PARTS, HEROES } from '../src/world/cbd.js';
import { LAYOUT } from '../src/world/catalog.js';
import { OVERVIEW } from '../src/world/controls.js';
import { buildLots, buildNetwork } from '../src/world/world.js';

function withCanvas(run) {
  const original = globalThis.document;
  globalThis.document = { createElement() {
    const art = { strings: [] };
    const gradient = { addColorStop() {} };
    const ctx = new Proxy({
      fillText(value) { art.strings.push(value); },
      createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      createLinearGradient: () => gradient, createRadialGradient: () => gradient,
    }, { get: (target, key) => target[key] ?? (() => {}) });
    return Object.assign(art, { getContext: () => ctx });
  } };
  try { run(); }
  finally { globalThis.document = original; }
}

test('外屏在抽样前只显示标识，真实抽样到达后更新，减少动态效果时停止滚动', () => withCanvas(() => {
  const built = buildExchange();
  const marquee = built.group.getObjectByName('exchange-marquee');
  assert.ok(marquee?.geometry.attributes.position.count >= 8, '四面共用行情带');
  const texture = marquee.material.map;
  const codes = texture.image.strings.join(' ');
  for (const code of ['USDC', 'EURC', 'ARC']) assert.ok(codes.includes(code), code);
  assert.ok(!codes.includes('37'));
  built.setTicker({ perMinute: 37, blocks: 20, from: 10, to: 29 });
  assert.ok(texture.image.strings.some(text => text.includes('37')));
  assert.ok(!texture.image.strings.some(text => /[▲▼]/.test(text)), '首份抽样只显示成交速率');
  built.setTicker({ perMinute: 42, blocks: 20, from: 28, to: 47 });
  assert.ok(!texture.image.strings.some(text => /[▲▼]/.test(text)), '重叠窗口不显示箭头');
  built.setTicker({ perMinute: 50, blocks: 20, from: 57, to: 76 });
  assert.ok(texture.image.strings.some(text => text.includes('▲') && text.includes('8')), '显示可比抽样的真实增量');
  built.setTicker({ perMinute: 43, blocks: 20, from: 80, to: 99 });
  assert.ok(texture.image.strings.some(text => text.includes('▼') && text.includes('7')), '显示可比抽样的真实下降');
  built.update(1, { reduced: false });
  assert.ok(texture.offset.x > 0);
  built.update(1, { reduced: true });
  assert.equal(texture.offset.x, 0);
  const corner = built.group.getObjectByName('exchange-corner-led');
  assert.ok(new Box3().setFromObject(corner).getSize(new Vector3()).y >= 18, '全高圆柱幕墙');
}));

test('塔身四角通高灯、两道围屏和四面冠屏在远景保留轮廓', () => withCanvas(() => {
  const { group } = buildExchange();
  const size = name => new Box3().setFromObject(group.getObjectByName(name)).getSize(new Vector3());
  const tower = group.getObjectByName('exchange-tower-glass');
  assert.ok(tower?.material.map?.isCanvasTexture, '主塔使用专用玻璃幕墙');
  assert.ok(size('exchange-tower-corners').y > 140, '四角灯沿整座主塔');
  const bands = group.getObjectByName('exchange-marquee');
  assert.ok(bands.geometry.attributes.position.count >= 32 && size('exchange-marquee').y >= 54, '两道四面横幅');
  assert.ok(size('exchange-crown-led').y >= 18, '楼冠使用全尺寸屏幕');
  const corner = size('exchange-corner-led');
  assert.ok(corner.x > 47 && corner.z > 40 && corner.y > 21, '裙房转角屏沿两面延展');
  bake(group, new MeshBasicMaterial({ vertexColors: true }));
  const lod = createVenueLod('exchange', group);
  lod.update(new Vector3(2500, 0, 0));
  assert.ok(lod.far.visible && !lod.near.visible, '总览切换到远景几何');
  const farLight = lod.far.children.find(mesh => mesh.material.isMeshBasicMaterial);
  assert.ok(farLight && new Box3().setFromObject(farLight).max.y > 186, '远景发光体延伸到塔冠');
}));

test('默认总览能越过金融区前排建筑看到四面冠屏的中心', () => withCanvas(() => {
  const clear = LAYOUT.filter(place => place.clear).map(({ pos, clear }) => [...pos, clear])
    .concat(HEROES.map(({ x, z, w }) => [x, z, w * 1.2]));
  const { majors } = buildNetwork(clear);
  const lots = buildLots(majors, clear);
  const { used } = buildFinance(new Scene(), lots, [], []);
  const { group } = buildExchange();
  const crown = group.getObjectByName('exchange-crown-led');
  const [px, pz] = LAYOUT.find(place => place.id === 'exchange').pos;
  const target = new Box3().setFromObject(crown).getCenter(new Vector3()).add(new Vector3(px, 0, pz));
  const camera = new Vector3(...OVERVIEW.pos);
  const up = new Vector3(0, 1, 0);
  const east = up.clone().cross(camera.clone().sub(target)).normalize();
  const buildings = [...FIN_PARTS, ...HEROES, ...lots.filter(lot => !used.has(lot))]
    .filter(({ x, z }) => Math.hypot(x - px, z - pz) < 410);
  for (const offset of [-5, 0, 5]) {
    const point = target.clone().addScaledVector(east, offset);
    for (const { x, y = 0, z, w, d = w, h, rot = 0 } of buildings) {
      const local = v => v.clone().sub(new Vector3(x, 0, z)).applyAxisAngle(up, -rot);
      const origin = local(camera), delta = local(point).sub(origin);
      const roof = new Box3(new Vector3(-w / 2, y, -d / 2), new Vector3(w / 2, y + h, d / 2));
      const hit = new Ray(origin, delta.clone().normalize()).intersectBox(roof, new Vector3());
      assert.ok(!hit || hit.distanceToSquared(origin) >= delta.lengthSq(), `冠屏被金融楼遮挡 ${x}, ${z}`);
    }
  }
}));

test('汇兑所保留十根柱与独立穹顶，入口翻牌沿用地图汇率并支持远景', () => withCanvas(() => {
  const built = BUILDERS.fx();
  assert.equal(built.group.children.filter(node => node.name === 'fx-column').length, 10);
  const dome = built.group.getObjectByName('fx-dome');
  assert.ok(dome?.position.y > 25);
  const board = built.group.getObjectByName('fx-rate-board');
  assert.ok(board?.position.y < 9);
  assert.ok(board.material.map.image.strings.includes('—'));
  built.setRate('1 EURC ≈ 1.151 USDC', '');
  assert.ok(board.material.map.image.strings.some(text => text.includes('1.151')));
  const parent = new Group();
  parent.add(built.group);
  bake(built.group, new MeshBasicMaterial({ vertexColors: true }));
  const lod = createVenueLod('fx', built.group);
  lod.update(new Vector3(2000, 0, 0));
  assert.ok(lod.far.visible && lod.info.triangles > 0);
}));

test('大厅屏墙三面贯通，空行情不产生拾取目标且跑马灯遵循减少动态效果', () => withCanvas(() => {
  const scene = new Scene();
  const screens = createScreens(scene);
  const wall = scene.getObjectByName('exchange-screen-wall');
  assert.equal(wall?.children.length, 3);
  const [left, back, right] = wall.children.map(mesh => new Box3().setFromObject(mesh));
  assert.ok(left.max.x >= back.min.x && right.min.x <= back.max.x, '两翼与主屏接合');
  assert.ok(left.max.z > 1 && right.max.z > 1 && back.max.z < 0, '两翼延伸到席位两侧');
  screens.updateState(exchangeInitial);
  screens.update(1000, undefined, false, false);
  assert.equal(screens.stats().cells, 12);
  assert.equal(screens.quoteTargets().length, 0);
  const belt = scene.getObjectByName('exchange-screen-ticker');
  assert.ok(belt?.material.map.offset.x > 0);
  screens.update(1000, undefined, false, true);
  assert.equal(belt.material.map.offset.x, 0);
}));
