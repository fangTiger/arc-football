import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { createInterior as post } from '../src/venue/post/scene.js';
import { createInterior as agents } from '../src/venue/agents/scene.js';
import { createInterior as launchpad } from '../src/venue/launchpad/scene.js';
import { buildCouncil } from '../src/venue/council/exterior.js';
import { createVenueLod } from '../src/world/lod.js';
import { bake } from '../src/world/static-batch.js';
import { same } from './helpers/same.mjs';

function browserGlobals(t) {
  const globals = {
    document: { createElement() {
      const methods = {
        createImageData(width, height) { return { data: new Uint8ClampedArray(width * height * 4) }; },
        getImageData(...args) { return this.createImageData(args[2], args[3]); },
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return this.createLinearGradient(); },
        measureText(value) { return { width: String(value).length * 18 }; },
      };
      return { getContext: () => new Proxy(methods, { get: (target, key) => target[key] ?? (() => {}) }) };
    } },
    matchMedia: () => ({ matches: false }),
    innerWidth: 1440,
    innerHeight: 900,
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : Reflect.deleteProperty(globalThis, key));
  }
}

const options = {
  engine: { renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }) } } },
  runtime: { follow: { get: () => false } },
};

for (const [name, create, height, detail] of [
  ['邮局', post, 13, '中央邮政大厅'],
  ['事务所', agents, 16, '身份档案灯格'],
  ['发射台', launchpad, 22, '格构发射塔'],
]) {
  test(`${name}默认场景具有高跨空间并保留原拾取入口`, t => {
    browserGlobals(t);
    const interior = create(options);
    t.after(() => interior.dispose());
    assert.ok(new Box3().setFromObject(interior.scene).max.y >= height, `${name}高跨空间不足`);
    const architecture = interior.scene.getObjectByName(detail);
    assert.ok(architecture, `${name}缺少主要建筑构件`);
    const targets = interior.interaction.targets();
    assert.ok(!targets.includes(architecture));
    if (create === post) {
      assert.equal(targets.length, 1);
      same(interior.interaction.resolve({ object: targets[0] }).root, targets[0], '告示板沿用原拾取对象');
    }
    if (create === agents) assert.equal(architecture.count, 88, '逐格发光的档案墙有八行十一列');
  });
}

test('议事厅加高后保持占地并以原有远景机制保留屋顶轮廓', t => {
  browserGlobals(t);
  for (const quality of ['high', 'low']) {
    const { group, anchor } = buildCouncil(quality);
    bake(group);
    const bounds = new Box3().setFromObject(group);
    assert.ok(bounds.max.y >= 46 && bounds.max.y <= 51, '议事厅高度适度增加');
    assert.ok(anchor.y > bounds.max.y);
    const footprint = new Box3();
    group.traverse(object => {
      if (object.isMesh && !object.userData.groundGlow) footprint.expandByObject(object, true);
    });
    assert.ok(footprint.getSize(new Vector3()).x < 60, '台阶和柱廊留在原有横向场地内');
    const lod = createVenueLod('council', group);
    lod.update(new Vector3(0, 0, 1500));
    assert.ok(lod.far.visible && !lod.near.visible);
    assert.ok(new Box3().setFromObject(lod.far).max.y >= 46, '远景保留灯笼亭轮廓');
    lod.update(new Vector3(0, 0, 150));
    assert.ok(lod.near.visible && !lod.far.visible);
  }
});
