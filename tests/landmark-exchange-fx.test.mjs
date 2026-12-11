import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Group, MeshBasicMaterial, PerspectiveCamera, Ray, Scene, Vector3 } from 'three';
import { buildExchange } from '../src/venue/exchange/exterior.js';
import { BUILDERS } from '../src/world/places.js';
import { bake } from '../src/world/kit.js';
import { createVenueLod } from '../src/world/lod.js';
import { createScreens } from '../src/venue/exchange/screens.js';
import { exchangeInitial } from '../src/venue/exchange/rules.js';
import { buildFinance, FIN_PARTS, HEROES } from '../src/world/cbd.js';
import { createCityControls, OVERVIEW } from '../src/world/controls.js';
import { buildLots, buildNetwork } from '../src/world/world.js';
import { planVenueSites } from '../src/world/venue-sites.js';
import { sitePoint, siteUV } from '../src/world/site-footprint.js';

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

function withFocus(sites, quality, width, height, run) {
  const previousWindow = globalThis.window, previousWidth = globalThis.innerWidth;
  globalThis.window = { __cityE2E: {} };
  globalThis.innerWidth = width;
  const scene = new Scene(), camera = new PerspectiveCamera(45, width / height);
  const places = Object.fromEntries([...sites, { id: 'bridge', x: 0, z: 0 }].map(site =>
    [site.id, { base: new Vector3(site.x, 0, site.z) }]));
  const controls = createCityControls({ camera, scene, places, low: quality === 'low',
    engine: { renderer: {} }, hud: { tv: () => false, interact() {} }, motion: { matches: true } });
  try {
    run(id => {
      const pose = controls.pose(id);
      camera.position.set(...pose.pos);
      camera.lookAt(...pose.target);
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      return camera;
    });
  } finally {
    controls.dispose();
    globalThis.window = previousWindow;
    globalThis.innerWidth = previousWidth;
  }
}

test('汇兑所和交易所的实体外观及前庭铺装完整落在各自场地内', () => withCanvas(() => {
  const sites = planVenueSites();
  for (const [id, build] of [['fx', BUILDERS.fx], ['exchange', buildExchange]]) {
    const site = sites.find(site => site.id === id);
    const { group } = build();
    group.position.set(site.x, 0, site.z);
    group.rotation.y = site.exteriorYaw ?? 0;
    group.updateMatrixWorld(true);
    const point = new Vector3();
    group.traverse(object => {
      if (!object.isMesh || object.isInstancedMesh || object.userData.groundGlow || !object.material.depthWrite) return;
      const pos = object.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        point.fromBufferAttribute(pos, i).applyMatrix4(object.matrixWorld);
        const [u, v] = siteUV(site, point.x, point.z);
        assert.ok(u > site.left + 1 && u < site.right - 1 && v > site.back + 1 && v < site.front - 1,
          `${id} 外观越过场地净距 (${u.toFixed(1)}, ${v.toFixed(1)})`);
      }
    });
  }
}));

test('宽屏、窄屏与底部抽屉取景都保留两处金融地标和前庭', () => withCanvas(() => {
  const sites = planVenueSites();
  const clear = [...sites, ...HEROES.map(h => [h.x, h.z, h.w * 1.2])];
  const up = new Vector3(0, 1, 0);
  const landmarks = [
    ['fx', [[-42, 6, 12], [42, 6, 12], [-34, 24, 12], [34, 24, 12], [0, .7, 34], [0, 36, 19], [0, 77, -6]]],
    ['exchange', [[-36, 1, 36], [35, 1, 36], [7, 1, 32], [0, 245, -8]]],
  ];
  for (const quality of ['high', 'low']) {
    const { roads, majors } = buildNetwork(clear, { quality });
    const lots = buildLots(majors, clear, { roads, quality });
    const { used } = buildFinance(new Scene(), lots, [], [], sites);
    const buildings = [...FIN_PARTS, ...lots.filter(lot => !used.has(lot)),
      ...HEROES.flatMap(b => [{ ...b, d: b.w * (b.d ?? 1) }, { ...b, w: b.w * 1.7, d: b.w * (b.d ?? 1) * 1.5, h: 22.5 }])];
    for (const [width, height] of [[1440, 900], [1000, 900], [800, 900], [390, 844]]) withFocus(sites, quality, width, height, pose => {
      for (const [id, outline] of landmarks) {
        const site = sites.find(site => site.id === id), camera = pose(id);
        const samples = [...outline, [0, .7, site.front - 1], [site.right - 2, .7, site.front - 1]];
        const nearby = buildings.filter(b => Math.hypot(b.x - site.x, b.z - site.z) < 600);
        for (const [x, y, z] of samples) {
          const [wx, wz] = sitePoint(site, x, z), point = new Vector3(wx, y, wz);
          for (const { x, y = 0, z, w, d, h, rot = 0 } of nearby) {
            const local = v => v.clone().sub(new Vector3(x, 0, z)).applyAxisAngle(up, -rot);
            const origin = local(camera.position), delta = local(point).sub(origin);
            const bounds = new Box3(new Vector3(-w / 2, y, -d / 2), new Vector3(w / 2, y + h, d / 2));
            const hit = new Ray(origin, delta.clone().normalize()).intersectBox(bounds, new Vector3());
            assert.ok(!hit || hit.distanceToSquared(origin) >= delta.lengthSq(),
              `${id} ${quality} ${width} 宽，采样点被楼块 ${x.toFixed(1)}, ${z.toFixed(1)} 遮挡`);
          }
          const projected = point.project(camera), px = (projected.x + 1) * width / 2, py = (1 - projected.y) * height / 2;
          const portrait = width < height;
          const bottom = portrait ? height / 2 + (id === 'fx' ? -14 : 16) : height - 105;
          assert.ok(px > 15 && px < width - (portrait ? 15 : 374) && py > (portrait ? 158 : 90) && py < bottom,
            `${id} ${quality} ${width} 宽，采样点被界面覆盖 (${px.toFixed(1)}, ${py.toFixed(1)})`);
        }
      }
    });
  }
}));

test('公寓楼与放映厅聚焦时完整显示楼顶和入口', () => {
  const sites = planVenueSites();
  withFocus(sites, 'high', 1440, 900, pose => {
    for (const [id, points] of [['apartments', [[0, 88, -3], [0, 0, 15]]], ['cinema', [[0, 64, -4], [0, 0, 31]]]]) {
      const { x, z } = sites.find(site => site.id === id);
      const camera = pose(id);
      for (const [dx, y, dz] of points) {
        const point = new Vector3(x + dx, y, z + dz).project(camera);
        assert.ok(point.y < .82 && point.y > -.78, `${id} 楼顶或入口超出构图`);
      }
    }
  });
});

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
  const sites = planVenueSites();
  const clear = [...sites, ...HEROES.map(({ x, z, w }) => [x, z, w * 1.2])];
  const { majors, roads } = buildNetwork(clear);
  const lots = buildLots(majors, clear, { roads });
  const { used } = buildFinance(new Scene(), lots, [], [], sites);
  const { group } = buildExchange();
  const crown = group.getObjectByName('exchange-crown-led');
  const { x: px, z: pz, exteriorYaw } = sites.find(site => site.id === 'exchange');
  group.position.set(px, 0, pz);
  group.rotation.y = exteriorYaw;
  group.updateMatrixWorld(true);
  const target = new Box3().setFromObject(crown).getCenter(new Vector3());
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
