import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Color, InstancedMesh, Matrix4, MeshBasicMaterial, PerspectiveCamera, Ray, Raycaster, Scene, Vector3 } from 'three';
import { setLang, lang } from '../src/i18n.js';
import { createCityControls, OVERVIEW } from '../src/world/controls.js';
import { LAYOUT } from '../src/world/catalog.js';
import { BUILDERS, setPlaceQuality } from '../src/world/places.js';
import { buildLending } from '../src/venue/lending/exterior.js';
import * as exteriors from '../src/world/exteriors.js';
import { portYard } from '../src/world/port-yard.js';
import { t as cityText } from '../src/world/i18n-city-common.js';
import { bake } from '../src/world/kit.js';
import { createVenueLod } from '../src/world/lod.js';
import { buildFinance, FIN_PARTS, HEROES } from '../src/world/cbd.js';
import { buildLots, buildNetwork, distToLine } from '../src/world/world.js';
import { planVenueSites } from '../src/world/venue-sites.js';

const sites = planVenueSites();
const clear = [...sites, ...HEROES.map(({ x, z, w }) => [x, z, w * 1.2])];
const { roads, majors } = buildNetwork(clear);
function mockCanvas(t, arcs) {
  const original = globalThis.document;
  t.after(() => { globalThis.document = original; });
  const strings = [];
  const context = {
    clearRect() {}, fillRect() {}, strokeRect() {}, putImageData() {},
    fillText(value) { strings.push(value); },
    save() {}, restore() {}, translate() {}, drawImage() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, scale() {}, fill() {}, stroke() {},
    arc(...args) { arcs?.push(args); },
    getImageData() { return {}; },
    createLinearGradient: () => ({ addColorStop() {} }),
    createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  return strings;
}

const harborMarketIds = ['workshop', 'dock', 'launchpad', 'gallery'];
const civicIds = ['post', 'agents'];
const cases = [
  ['arcade', 49, [0, 22, 0], [0, 6, 13]],
  ['gold', 65, [0, 20, 0], [0, 5, 9]],
  ['keys', 41, [0, 30, 0], [0, 10, 0]],
  ['vending', 41, [0, 28, 0], [0, 9, -4]],
  ['newsstand', 17, [0, 13, 0], [0, 3, 4]],
  ['workshop', 40, [0, 21.5, 3], [0, 6, 20]],
  ['dock', 41.8, [0, 44, 4], [0, 16, 4]],
  ['launchpad', 42, [0, 18.5, 3], [5, 3, 8]],
  ['gallery', 32, [0, 24, 3], [0, 7, 17]],
  ['post', 43, [0, 22, 0], [0, 5, 13]],
  ['agents', 55, [0, 28, 3], [0, 7, 18]],
];

for (const [id, height, label, entrance] of cases) {
  test(id + ' 地标在原位置留出车道并保留远景屋顶轮廓', t => {
    mockCanvas(t);

    const { group, anchor, hub, frontage } = exteriors[id]('high');
    assert.deepEqual(anchor.toArray(), label);
    assert.deepEqual(hub.toArray(), entrance);
    if (harborMarketIds.includes(id) || civicIds.includes(id)) {
      assert.ok(new Box3().setFromObject(group, true).max.y >= height, '实体高度应达到地标要求');
    }
    if (id === 'post') assert.equal(frontage, 15.9);
    if (id === 'dock') {
      assert.equal(frontage, 6);
      const envelope = new Box3().setFromObject(group, true);
      assert.ok(envelope.min.x > -44 && envelope.max.x < 44 && envelope.min.z > -9 && envelope.max.z < 22);
    }
    if (harborMarketIds.includes(id) || civicIds.includes(id)) {
      group.traverse(object => {
        if (object.userData.groundGlow) assert.ok(object.position.y > .4, '门前光池应位于地面上方');
      });
    }
    // 对实际构件逐件抽样，避开会跨过不规则地块边缘的整屋包围盒。
    const [x, z] = LAYOUT.find(place => place.id === id).pos;
    const nearbyRoads = roads.filter(road => distToLine(road.pts, x, z) < 60);
    group.updateMatrixWorld(true);
    function checkRoadClearance(bounds) {
      const width = Math.max(1, Math.ceil(bounds.max.x - bounds.min.x));
      const depth = Math.max(1, Math.ceil(bounds.max.z - bounds.min.z));
      for (let i = 0; i <= width; i++) for (let j = 0; j <= depth; j++) {
        const px = x + bounds.min.x + i / width * (bounds.max.x - bounds.min.x);
        const pz = z + bounds.min.z + j / depth * (bounds.max.z - bounds.min.z);
        for (const road of nearbyRoads) {
          assert.ok(distToLine(road.pts, px, pz) > road.w / 2, `外观应避开车道 ${px - x} ${pz - z}`);
        }
      }
    }
    const instance = new Matrix4();
    group.traverse(mesh => {
      if (!mesh.isMesh || mesh.userData.groundGlow || mesh.userData.bigGlow) return;
      if (!mesh.isInstancedMesh) {
        checkRoadClearance(new Box3().setFromObject(mesh, true));
      } else {
        const bounds = new Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, instance);
          checkRoadClearance(bounds.clone().applyMatrix4(instance.premultiply(mesh.matrixWorld)));
        }
      }
    });

    const bakedNeon = new MeshBasicMaterial({ vertexColors: true });
    bake(group, bakedNeon);
    const { far } = createVenueLod(id, group);
    assert.ok(far.children.length > 0 && far.children.length <= 2);
    const bounds = new Box3().setFromObject(far, true);
    assert.ok(bounds.max.y >= height, '远景应保有增高后的屋顶轮廓');
  });
}

test('游戏厅像素幕墙仅在近景播放并尊重减少动态效果', t => {
  mockCanvas(t);
  const { group, update } = exteriors.arcade('high');
  bake(group, new MeshBasicMaterial({ vertexColors: true }));
  const { near, far, update: updateLod } = createVenueLod('arcade', group);
  const display = near.getObjectByName('像素幕墙');
  const texture = display.material.map;
  const blade = display.parent.children.find(mesh => mesh.userData.sign).material.map;
  const bulbs = display.parent.children.find(mesh => mesh.isInstancedMesh).instanceColor;
  const trails = display.parent.children.find(object => object.isGroup).children[0];
  const versions = () => [texture.version, blade.version, bulbs.version];
  assert.ok(far.children.every(mesh => !mesh.material.map));
  const opening = versions();
  update(1, { reduced: false });
  assert.ok(versions().every((version, i) => version > opening[i]));
  assert.notEqual(trails.rotation.z, 0);

  update(1, { reduced: true });
  const staticFrame = versions();
  assert.equal(trails.rotation.z, 0);
  update(2, { reduced: true });
  assert.deepEqual(versions(), staticFrame);

  updateLod(new Vector3(0, 1000, 1500));
  assert.equal(near.visible, false);
  update(3, { reduced: false });
  assert.deepEqual(versions(), staticFrame);
  assert.equal(trails.rotation.z, 0);
});

test('金店外观与相邻金融楼裙房留有净距', t => {
  mockCanvas(t);
  buildFinance(new Scene(), buildLots(majors, clear, { roads }), [], [], sites);
  const [x, z] = LAYOUT.find(place => place.id === 'gold').pos;
  const podiums = FIN_PARTS.filter(lot => lot.y === 0 && Math.hypot(lot.x - x, lot.z - z) < 100);
  assert.ok(podiums.length);
  const { group } = exteriors.gold('high');
  group.updateMatrixWorld(true);
  group.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material.depthWrite) return;
    const bounds = new Box3().setFromObject(mesh, true);
    for (const lot of podiums) {
      if (bounds.min.y >= lot.h) continue;
      const sin = Math.sin(lot.rot), cos = Math.cos(lot.rot);
      const nx = Math.max(1, Math.ceil(bounds.max.x - bounds.min.x));
      const nz = Math.max(1, Math.ceil(bounds.max.z - bounds.min.z));
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        const dx = x + bounds.min.x + (bounds.max.x - bounds.min.x) * i / nx - lot.x;
        const dz = z + bounds.min.z + (bounds.max.z - bounds.min.z) * j / nz - lot.z;
        assert.ok(Math.abs(dx * cos - dz * sin) > lot.w / 2 || Math.abs(dx * sin + dz * cos) > lot.d / 2,
          `金楼应与相邻裙房留有净距 ${bounds.min.toArray()} ${bounds.max.toArray()} / ${lot.x-x} ${lot.z-z}`);
      }
    }
  });
});

test('金冠在默认总览的金融塔楼间露出', t => {
  mockCanvas(t);
  const lots = buildLots(majors, clear, { roads });
  const { used } = buildFinance(new Scene(), lots, [], [], sites);
  const [x, z] = LAYOUT.find(place => place.id === 'gold').pos;
  const { group } = exteriors.gold('high');
  const crown = group.getObjectByName('金冠');
  assert.ok(crown, '应存在金冠实体');
  const target = new Box3().setFromObject(crown).getCenter(new Vector3()).add(new Vector3(x, 0, z));
  const camera = new Vector3(...OVERVIEW.pos);
  const parts = [...FIN_PARTS, ...HEROES, ...lots.filter(lot => !used.has(lot))];
  const up = new Vector3(0, 1, 0);
  const across = up.clone().cross(camera.clone().sub(target)).normalize();
  for (const offset of [-5, 0, 5]) {
    const point = target.clone().addScaledVector(across, offset);
    const distance = camera.distanceTo(point);
    for (const { x, y = 0, z, w, d = w, h, rot = 0 } of parts) {
      const local = p => p.clone().sub(new Vector3(x, 0, z)).applyAxisAngle(up, -rot);
      const origin = local(camera);
      const ray = new Ray(origin, local(point).sub(origin).normalize());
      const hit = ray.intersectBox(new Box3(new Vector3(-w / 2, y, -d / 2), new Vector3(w / 2, y + h, d / 2)), new Vector3());
      assert.ok(!hit || hit.distanceTo(origin) >= distance, `金冠被金融楼遮挡 ${x}, ${z}`);
    }
  }
});

test('代理人事务所聚焦时普通楼块不遮挡门厅、台阶和招牌', t => {
  mockCanvas(t);
  const originalWindow = globalThis.window;
  globalThis.window = { __cityE2E: true };
  t.after(() => {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  });
  const [x, z] = LAYOUT.find(place => place.id === 'agents').pos;
  const base = new Vector3(x, 0, z);
  const { hub } = exteriors.agents('high');
  const camera = new PerspectiveCamera(43, 1440 / 900, 3, 30_000);
  const controls = createCityControls({
    camera, places: { bridge: { base: new Vector3() }, agents: { base } },
    scene: new Scene(), motion: { matches: true },
    engine: { renderer: { domElement: {} } },
    hud: { tv: () => false, interact() {} },
  });
  t.after(() => controls.dispose());
  const origin = new Vector3(...controls.pose('agents').pos);
  const up = new Vector3(0, 1, 0);
  // 沿台阶与招牌宽度取样，避免只测中心时漏掉从画面一侧伸入的楼体。
  const targets = [['门厅', hub]];
  for (const offset of [-1, 0, 1]) {
    targets.push(['台阶', new Vector3(offset * 8, .66, 23.4)],
      ['招牌', new Vector3(offset * 7, 12.31, 18.36)]);
  }
  for (const quality of ['high', 'low']) {
    const network = buildNetwork(clear, { quality });
    const lots = buildLots(network.majors, clear, { quality, roads: network.roads });
    for (const { x, z, w, d, h, rot } of lots) {
      const at = new Vector3(x, 0, z);
      const localOrigin = origin.clone().sub(at).applyAxisAngle(up, -rot);
      const bounds = new Box3(new Vector3(-w / 2, 0, -d / 2), new Vector3(w / 2, h, d / 2));
      for (const [name, point] of targets) {
        const delta = point.clone().add(base).sub(at).applyAxisAngle(up, -rot).sub(localOrigin);
        const ray = new Ray(localOrigin, delta.clone().normalize());
        const hit = ray.intersectBox(bounds, new Vector3());
        assert.ok(!hit || hit.distanceToSquared(localOrigin) >= delta.lengthSq(),
          `${quality} 画质的${name}被普通楼块遮挡（${x.toFixed(1)}, ${z.toFixed(1)}）`);
      }
    }
  }
});

for (const [id, name, readFrame] of [
  ['keys', '钥匙流光', mesh => mesh.material.map.offset.x],
  ['vending', '跨巷灯珠', mesh => mesh.material.color.r],
  ['newsstand', '环形字幕', mesh => mesh.material.map.offset.x],
  ['workshop', '龙门吊小车', mesh => mesh.position.x],
  ['dock', '码头流光', mesh => mesh.material.map.offset.x],
  ['launchpad', '发射塔光脉冲', mesh => mesh.position.y],
  ['gallery', '画作轮播', group => group.children[0].material.color.r],
  ['post', '信封徽灯', mesh => mesh.material.color.r],
  ['agents', '档案墙', mesh => mesh.instanceColor.array[0]],
]) {
  test(id + ' 地标动画仅在近景播放并尊重减少动态效果', t => {
    mockCanvas(t);
    const { group, update } = exteriors[id]('high');
    bake(group, new MeshBasicMaterial({ vertexColors: true }));
    const { near, update: updateLod } = createVenueLod(id, group);
    const mesh = near.getObjectByName(name);
    assert.ok(mesh, '动画构件应随近景显示');
    const opening = readFrame(mesh);
    update(2, { reduced: false });
    assert.notEqual(readFrame(mesh), opening);

    update(3, { reduced: true });
    const staticFrame = readFrame(mesh);
    update(6, { reduced: true });
    assert.equal(readFrame(mesh), staticFrame);

    updateLod(new Vector3(0, 1000, 1500));
    assert.equal(near.visible, false);
    update(10, { reduced: false });
    assert.equal(readFrame(mesh), staticFrame);
  });
}

test('钥匙亮度随场所活跃度变化', t => {
  mockCanvas(t);
  const { group, activity } = exteriors.keys('high');
  const key = group.getObjectByName('钥匙流光');
  assert.ok(key);
  assert.ok(key.material.color.r > 1, '流光峰值应高于泛光阈值');
  const outline = group.getObjectByName('钥匙暖金描边');
  const glow = group.getObjectByName('钥匙柔光');
  assert.ok(outline?.parent === group, '描边应随主体进入远景合批');
  assert.ok(glow?.parent === key.parent, '柔光应随近景显示');
  activity(.8);
  const dim = key.material.color.r;
  activity(1.4);
  assert.ok(key.material.color.r > dim);
});

test('自贩长廊使用原创商品图案和灯牌文字', t => {
  const strings = mockCanvas(t);
  const { group } = exteriors.vending('high');
  assert.ok(strings.includes('NIGHT'));
  assert.ok(strings.every(text => !/x402|usdc/i.test(text)));
  const panels = group.getObjectByName('内外售货机格');
  assert.ok(panels?.material.map);
  group.updateMatrixWorld(true);
  const tint = new Color();
  for (const side of [-1, 1]) {
    const brightness = (x, direction) => {
      const ray = new Raycaster(new Vector3(x, 7.5, 1.7), new Vector3(direction, 0, 0));
      const hits = [];
      InstancedMesh.prototype.raycast.call(panels, ray, hits);
      assert.ok(hits.length, '面向街道和巷内的中层机格均应可见');
      panels.getColorAt(hits[0].instanceId, tint);
      return tint.r;
    };
    const ratio = brightness(side * 20, -side) / brightness(side * 9, side);
    assert.ok(ratio >= .55 && ratio <= .65, '外墙机格亮度应约为内墙的六成');
  }
  assert.ok(group.getObjectByName('主机塔冠环')?.parent === group, '冠环应进入远景合批');
});

test('报刊亭字幕随语言切换重绘一次并连续滚动', t => {
  const strings = mockCanvas(t);
  const document = globalThis.document;
  const language = lang();
  function selectLanguage(value) {
    delete globalThis.document;
    try { setLang(value); } finally { globalThis.document = document; }
  }
  t.after(() => {
    const activeDocument = globalThis.document;
    delete globalThis.document;
    try { setLang(language); } finally { globalThis.document = activeDocument; }
  });
  selectLanguage('zh');
  const { group, update } = exteriors.newsstand('high');
  const texture = group.getObjectByName('环形字幕')?.material.map;
  assert.ok(texture);
  const covers = group.getObjectByName('报架和橱窗封面');
  assert.ok(covers?.isInstancedMesh);
  covers.computeBoundingBox();
  assert.ok(covers.boundingBox.max.y > 4, '封面应延伸到下层橱窗内');
  assert.ok(group.getObjectByName('穹顶灯环'));
  assert.ok(strings.some(text => text.includes('钟楼准点报时')));
  selectLanguage('en');
  const count = strings.length;
  texture.userData.localize();
  assert.ok(strings.slice(count).some(text => text.includes('The clock tower strikes on time')));
  const version = texture.version;
  texture.userData.localize();
  update(2, { reduced: false });
  update(4, { reduced: false });
  assert.equal(texture.version, version, '滚动时只更新偏移');
});

test('三处地标的装饰实例不参与射线拾取，低档省略人群', t => {
  mockCanvas(t);
  const raycaster = new Raycaster();
  const matrix = new Matrix4();
  const origin = new Vector3(), direction = new Vector3();
  for (const id of ['keys', 'vending', 'newsstand', ...harborMarketIds, ...civicIds]) {
    const high = exteriors[id]('high').group;
    const low = exteriors[id]('low').group;
    const crowdCount = group => group.children.filter(object => object.userData.exteriorDetail).length;
    assert.ok(crowdCount(high) > crowdCount(low), id);
    if (harborMarketIds.includes(id) || civicIds.includes(id)) assert.equal(crowdCount(low), 0, id);
    const instances = [];
    high.updateMatrixWorld(true);
    high.traverse(mesh => { if (mesh.isInstancedMesh) instances.push(mesh); });
    assert.ok(instances.length, id);
    for (const mesh of instances) {
      assert.ok(Object.hasOwn(mesh, 'raycast'), id);
      mesh.getMatrixAt(0, matrix);
      matrix.premultiply(mesh.matrixWorld);
      origin.set(0, 0, 0).applyMatrix4(matrix);
      direction.set(0, 0, 1).transformDirection(matrix);
      raycaster.set(origin.addScaledVector(direction, 2), direction.negate());
      const nativeHits = [];
      InstancedMesh.prototype.raycast.call(mesh, raycaster, nativeHits);
      assert.ok(nativeHits.length > 0, id);
      const hits = [];
      mesh.raycast(raycaster, hits);
      assert.equal(hits.length, 0, id);
    }
  }
});

test('三处地标的聚焦机位容纳建筑和前庭并给介绍卡留位', t => {
  mockCanvas(t);
  const originalWindow = globalThis.window, originalWidth = globalThis.innerWidth;
  globalThis.window = { __cityE2E: true };
  t.after(() => {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalWidth === undefined) delete globalThis.innerWidth;
    else globalThis.innerWidth = originalWidth;
  });
  const ids = ['keys', 'vending', 'newsstand', ...harborMarketIds];
  const places = { bridge: { base: new Vector3() } };
  for (const id of ids) {
    const [x, z] = LAYOUT.find(place => place.id === id).pos;
    const { group } = exteriors[id]('high');
    const base = new Vector3(x, 0, z);
    group.position.copy(base);
    group.updateMatrixWorld(true);
    places[id] = { id, base, group };
  }
  const camera = new PerspectiveCamera(43, 1, 3, 30_000);
  const controls = createCityControls({
    camera, places, scene: new Scene(), motion: { matches: true },
    engine: { renderer: { domElement: {} } },
    hud: { tv: () => false, interact() {} },
  });
  t.after(() => controls.dispose());
  const point = new Vector3();
  const matrix = new Matrix4();
  const lots = buildLots(majors, clear, { roads }).filter(lot => Math.hypot(lot.x + 150, lot.z - 790) < 100);
  const up = new Vector3(0, 1, 0);
  for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]]) {
    globalThis.innerWidth = width;
    camera.aspect = width / height;
    for (const id of ids) {
      const { pos, target, fov } = controls.pose(id);
      camera.position.fromArray(pos);
      camera.lookAt(new Vector3(...target));
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      if (id === 'newsstand') {
        // 复核报刊亭沿街的楼体是否挡住售卖窗和穹顶。
        for (const [x, y, z] of [[0, 16, 0], [0, 4, 6], [0, .34, 9]]) {
          const dest = new Vector3(x, y, z).add(places[id].base);
          for (const lot of lots) {
            const at = new Vector3(lot.x, 0, lot.z);
            const origin = camera.position.clone().sub(at).applyAxisAngle(up, -lot.rot);
            const target = dest.clone().sub(at).applyAxisAngle(up, -lot.rot);
            const ray = new Ray(origin, target.clone().sub(origin).normalize());
            const hit = ray.intersectBox(new Box3(
              new Vector3(-lot.w / 2, 0, -lot.d / 2),
              new Vector3(lot.w / 2, lot.h, lot.d / 2),
            ), new Vector3());
            assert.ok(!hit || hit.distanceTo(origin) >= target.distanceTo(origin),
              `报刊亭应避开沿街楼体遮挡 ${width}×${height}`);
          }
        }
      }
      const cardLeft = 1 - 2 * 362 / width;
      places[id].group.traverse(mesh => {
        if (!mesh.isMesh || mesh.userData.groundGlow || (mesh.isInstancedMesh && !harborMarketIds.includes(id))) return;
        const position = mesh.geometry.attributes.position;
        for (let instance = 0; instance < (mesh.isInstancedMesh ? mesh.count : 1); instance++) {
          if (mesh.isInstancedMesh) {
            mesh.getMatrixAt(instance, matrix);
            matrix.premultiply(mesh.matrixWorld);
          } else matrix.copy(mesh.matrixWorld);
          for (let i = 0; i < position.count; i++) {
            point.fromBufferAttribute(position, i).applyMatrix4(matrix).project(camera);
            assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1, `${id} ${width}×${height}`);
            if (width > 650) assert.ok(point.x < cardLeft, `${id} ${width}×${height} 应位于右侧介绍卡左边`);
          }
        }
      });
    }
  }
});

test('港口与市集四处地标在桌面聚焦时至少占三成画高并避开介绍卡', t => {
  mockCanvas(t);
  const originalWindow = globalThis.window, originalWidth = globalThis.innerWidth;
  globalThis.window = { __cityE2E: true };
  globalThis.innerWidth = 1440;
  t.after(() => {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalWidth === undefined) delete globalThis.innerWidth;
    else globalThis.innerWidth = originalWidth;
  });
  const base = new Vector3();
  const places = { bridge: { base } };
  const ids = [...harborMarketIds, ...civicIds];
  for (const id of ids) places[id] = { base };
  const camera = new PerspectiveCamera(43, 1440 / 900, 3, 30_000);
  const controls = createCityControls({
    camera, places, scene: new Scene(), motion: { matches: true },
    engine: { renderer: { domElement: {} } },
    hud: { tv: () => false, interact() {} },
  });
  t.after(() => controls.dispose());
  for (const id of ids) {
    const { group } = exteriors[id]('high');
    const bounds = new Box3();
    group.updateMatrixWorld(true);
    group.traverse(mesh => {
      if (mesh.isMesh && !mesh.userData.groundGlow) bounds.expandByObject(mesh, true);
    });
    const { pos, target, fov } = controls.pose(id);
    camera.position.fromArray(pos);
    const aim = new Vector3(...target);
    camera.lookAt(aim);
    if (civicIds.includes(id)) {
      const distance = camera.position.distanceTo(aim);
      assert.ok(distance >= 110 && distance <= 170, `${id} 聚焦距离 ${distance.toFixed(1)} 米`);
    }
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const corners = [];
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) corners.push(new Vector3(x, y, z).project(camera));
      }
    }
    const height = 450 * (Math.max(...corners.map(p => p.y)) - Math.min(...corners.map(p => p.y)));
    const right = 720 * (1 + Math.max(...corners.map(p => p.x)));
    assert.ok(height >= 270, `${id} 投影高度 ${height.toFixed(1)} px 应至少为 270 px`);
    if (civicIds.includes(id)) {
      assert.ok(corners.every(p => p.x >= -1 && Math.abs(p.y) <= 1), `${id} 主体应完整入镜`);
    }
    assert.ok(right <= 1078, `${id} 投影右边缘 ${right.toFixed(1)} px 应位于介绍卡左侧`);
  }
});

test('工坊前庭在各画质下均留出完整的集装箱净空', t => {
  mockCanvas(t);
  const [x, z] = LAYOUT.find(place => place.id === 'workshop').pos;
  const dock = LAYOUT.find(place => place.id === 'dock').pos;
  for (const low of [false, true]) {
    const scene = new Scene();
    portYard(scene, [], dock, low);
    const boxes = scene.getObjectByName('port-containers');
    const matrix = new Matrix4();
    const local = new Box3().setFromBufferAttribute(boxes.geometry.attributes.position);
    for (let i = 0; i < boxes.count; i++) {
      boxes.getMatrixAt(i, matrix);
      const bounds = local.clone().applyMatrix4(matrix);
      assert.ok(bounds.max.x <= x - 28 || bounds.min.x >= x + 28 ||
        bounds.max.z <= z + 13 || bounds.min.z >= z + 42, '整个箱垛应位于前庭之外');
    }
  }
});

for (const id of ['launchpad', 'gallery']) {
  test(id + ' 招牌沿用现有文案，原创装饰贴图不含其他文字', t => {
    const strings = mockCanvas(t);
    const { group } = exteriors[id]('high');
    assert.deepEqual(strings, [cityText('cityPlace_' + id)]);
    if (id === 'launchpad') assert.ok(group.getObjectByName('原创火箭'));
    else {
      const works = group.getObjectByName('画作轮播');
      assert.equal(works?.children.length, 4);
      assert.ok(works.children.every(art => art.material.map));
    }
  });
}

test('钟楼保持原高度与锚点，石板节间的光缝为暖金', t => {
  mockCanvas(t);
  const { group, anchor, hub } = exteriors.clock('high');
  assert.deepEqual(anchor.toArray(), [0, 117.60000000000001, 0]);
  assert.deepEqual(hub.toArray(), [0, 81.30000000000001, 0]);
  assert.ok(Math.abs(new Box3().setFromObject(group, true).max.y - 111.6784) < .001);
  const seam = group.children.find(mesh => mesh.material?.isMeshBasicMaterial && Math.abs(mesh.position.y - 9.15) < .001);
  assert.ok(seam && seam.material.color.r > seam.material.color.b, '塔身光缝应为暖色');
  const rings = group.children.filter(mesh => mesh.geometry?.type === 'RingGeometry');
  const spokes = group.children.filter(mesh => mesh.geometry?.parameters?.width === 9 &&
    mesh.geometry.parameters.height === .12);
  const lamps = group.children.filter(mesh => mesh.geometry?.parameters?.radiusTop === .42);
  assert.equal(rings.length, 2);
  assert.equal(spokes.length, 24);
  assert.equal(lamps.length, 4);
  assert.ok([...rings, ...spokes].every(mesh => mesh.position.y > .4), '广场标线应高于地表');
  assert.ok(rings.every(mesh => mesh.material.color.r >= .8 && mesh.material.color.r <= 1 &&
    mesh.material.color.r > mesh.material.color.g), '两道环线应为清晰的暖金色');
  assert.ok(spokes.every(mesh => Math.abs(mesh.material.color.r - .45) < .02 &&
    mesh.material.color.r > mesh.material.color.b), '放射线应为低亮度暖白');
  assert.ok(lamps.every(mesh => mesh.material.color.r > 1.12), '四角灯头应比原来更亮');
});

test('钟面绘制区块读数和秒数，只在收到更新时推进刻度', t => {
  const arcs = [];
  const strings = mockCanvas(t, arcs);
  const { group, setHead, update } = exteriors.clock('high');
  let texture;
  group.traverse(mesh => {
    if (mesh.isMesh && mesh.material.map?.image.width === 1024) texture = mesh.material.map;
  });
  assert.ok(texture, '钟面应使用画布贴图');
  const version = texture.version;
  setHead(1234, '区块', '2.4 秒', true);
  assert.equal(texture.version, version + 1);
  assert.deepEqual(strings, ['区块', '#' + (1234).toLocaleString(), '2.4 秒']);
  const tick = arcs.at(-1)[3];
  setHead(1235, '区块', '2.5 秒', false);
  assert.equal(texture.version, version + 2);
  assert.equal(arcs.at(-1)[3], tick);
  setHead(1236, '区块', '2.6 秒', true);
  assert.equal(texture.version, version + 3);
  assert.notEqual(arcs.at(-1)[3], tick);
  update(2, { reduced: false });
  assert.equal(texture.version, version + 3);
});

test('邮局保留原招牌并使用无字的原创信封徽灯', t => {
  const strings = mockCanvas(t);
  const { group } = exteriors.post('high');
  assert.deepEqual(strings, [cityText('cityPlace_post')]);
  const badge = group.getObjectByName('信封徽灯');
  assert.ok(badge && !badge.material.map, '徽灯应由无字几何构成');
  const faces = group.children.filter(child => child.name === '塔亭分格');
  assert.equal(faces.length, 4, '塔亭四面均应分格');
  for (const face of faces) {
    const levels = face.children.filter(mesh => mesh.name === '塔亭光板').map(mesh => mesh.material.color.r);
    assert.equal(levels.length, 3);
    assert.ok(levels.every(level => level > 0 && level < .25) &&
      levels[1] > levels[0] && levels[1] > levels[2], '光板保持低亮度，中央一格略亮');
  }
});

test('金融区三座地标在两档画质保留扩建体量和远景轮廓', t => {
  mockCanvas(t);
  t.after(() => setPlaceQuality('high'));
  for (const quality of ['high', 'low']) {
    setPlaceQuality(quality);
    for (const [id, build, height, span] of [
      ['vault', BUILDERS.vault, 35, 43],
      ['mint', BUILDERS.mint, 39, 65],
      ['lending', () => buildLending(quality), 30, 50],
    ]) {
      const { group } = build();
      const bounds = new Box3();
      group.traverse(object => {
        if (object.isMesh && !object.userData.groundGlow) bounds.expandByObject(object, true);
      });
      assert.ok(bounds.max.y >= height, id + ' 冠顶达到约定高度');
      assert.ok(bounds.max.x - bounds.min.x >= span, id + ' 主体与前庭形成足够宽度');
      bake(group);
      const { far, update } = createVenueLod(id, group);
      update(new Vector3(1600, 0, 1600));
      assert.ok(far.visible && far.children.length <= 2 && far.children.length > 0, id + ' 切到远景后保持合批外观');
      assert.ok(new Box3().setFromObject(far).max.y >= height, id + ' 远景网格保留冠顶或烟囱');

    }
  }
});

test('造币厂两翼与锯齿天窗延伸厂区，同时保留地块及中央前庭', t => {
  mockCanvas(t);
  t.after(() => setPlaceQuality('high'));
  const site = sites.find(land => land.id === 'mint');
  for (const quality of ['high', 'low']) {
    setPlaceQuality(quality);
    const { group } = BUILDERS.mint();
    group.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(group, true);
    assert.ok(bounds.min.x < -49 && bounds.max.x > 49 && bounds.min.z < -31, '左右两翼及后场增加实体体量');
    const point = new Vector3();
    group.traverse(object => {
      if (!object.isMesh || object.userData.groundGlow || object.userData.bigGlow) return;
      const { position } = object.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
        const u = site.cos * point.x + site.sin * point.z, v = -site.sin * point.x + site.cos * point.z;
        assert.ok(u > site.left + 3 && u < site.right - 3 && v > site.back + 3 && v < site.front - 3,
          '厂房构件给地块边缘留出道路净空 ' + u.toFixed(2) + ', ' + v.toFixed(2));
        assert.ok(point.z < 27 || Math.abs(point.x) > 10 || point.y < 4, '中央前庭保留开敞视线');
      }
    });
    assert.ok(group.getObjectByName('造币厂锯齿天窗')?.children.some(mesh => mesh.material.isMeshBasicMaterial), '屋顶保留暖橙采光面');
  }
});

test('金库铜穹顶有分片贴图，台阶和柱廊补光合批', t => {
  mockCanvas(t);
  setPlaceQuality('high');
  const { group } = BUILDERS.vault();
  const dome = group.getObjectByName('金库铜穹顶');
  assert.ok(dome?.geometry.type === 'LatheGeometry', '穹顶有连续竖肋曲面');
  assert.ok(dome.material.map?.isTexture && dome.material.emissiveMap?.isTexture);
  exteriors.dressExterior('vault', group);
  const wash = group.getObjectByName('金库入口暖光');
  assert.ok(wash?.isInstancedMesh && wash.count >= 12 && wash.userData.groundGlow);
});
