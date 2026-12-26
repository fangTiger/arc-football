// 夜市写实外景：发布的网格与布局完整，布局留出通道且不出场地，替换与节日换装互不重叠。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Group } from 'three';
import { BUILDERS } from '../src/world/places.js';
import { planVenueSites } from '../src/world/venue-sites.js';
import { readPack } from './helpers/pack.mjs';

const read = name => readFile(new URL('../public/assets/street/' + name, import.meta.url));
const info = JSON.parse(await read('market.json')), data = Buffer.from(await readPack(new URL('../public/assets/street/market.pack', import.meta.url)));
const site = planVenueSites().find(({ id }) => id === 'bazaar'), { layout } = info;

test('网格数据完整：索引不越界，贴图坐标与各部件都在文件内', () => {
  assert.deepEqual(Object.keys(info.models).sort(), ['dessert', 'dimsum', 'fruit', 'fruit-goods', 'gate', 'grill', 'grill-goods', 'table']);
  for (const [name, { at, vertices, index, indices }] of Object.entries(info.models)) {
    assert.ok(at % 4 === 0 && index % 2 === 0 && at + vertices * 12 <= data.length && index + indices * 2 <= data.length, name + ' 超出文件');
    assert.ok(indices % 3 === 0 && indices > 0, name);
    let top = 0;
    for (let i = 0; i < indices; i++) top = Math.max(top, data.readUInt16LE(index + i * 2));
    assert.equal(top, vertices - 1, name + ' 索引与顶点数不符');
  }
});

test('摊位、灯杆和顾客都在场地内，门前通道没有摊位', () => {
  const inside = (x, z, gap) => x > site.left + gap && x < site.right - gap && z > site.back + gap && z < site.front - gap;
  const stalls = layout.stalls.filter(([kind]) => kind < 4);
  assert.ok(stalls.length >= 36);
  for (const [, x, z] of stalls) {
    assert.ok(inside(x, z, 5), '摊位越出场地');
    assert.ok(Math.abs(x - layout.aisle) > 3.2 + 4.5, '摊位占用通道');
  }
  for (const [i, a] of stalls.entries()) for (const b of stalls.slice(i + 1)) assert.ok(Math.abs(a[1] - b[1]) > 6.8 || Math.abs(a[2] - b[2]) > 7, '摊位重叠');
  for (const [x, z] of [...layout.poles, ...layout.crowd]) assert.ok(inside(x, z, 1.5), '灯杆或顾客越出场地');
  for (const [x, z] of layout.poles) assert.ok(Math.abs(x - layout.aisle) > 4.6, '灯杆立在通道上');
});

test('写实外景与原模型、圣诞市集不同时出现，撤下后还原', t => {
  const original = globalThis.document;
  t.after(() => { globalThis.document = original; });
  const context = new Proxy({}, { get: (_, key) => key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  const place = BUILDERS.bazaar(), real = new Group(), plain = () => place.group.children.filter(({ userData, isInstancedMesh }) => isInstancedMesh || userData.sign).every(({ visible }) => visible);
  const levels = [];
  assert.ok(plain());
  place.useRealistic(real, level => levels.push(level));
  assert.ok(!plain() && real.visible);
  place.activity(.7);
  assert.deepEqual(levels, [.7]);
  place.setFestive(true);
  assert.ok(!plain() && !real.visible, '节日期间两者都应收起');
  place.setFestive(false);
  assert.ok(!plain() && real.visible);
  place.useRealistic(null);
  assert.ok(plain(), '撤下后应恢复原模型');
});
