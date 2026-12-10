import test from 'node:test';
import assert from 'node:assert/strict';
import { same } from './helpers/same.mjs';
import * as players from '../src/render/players.js';
import { rng } from '../src/render/textures.js';

test('工人和球员共用人形关节、部件及姿态应用', () => {
  assert.equal(typeof players.createHumanRig, 'function');
  const actor = players.createHumanRig(rng(23));
  same(actor.shL.parent, actor.chest, '左肩应挂在胸部');
  same(actor.elL.parent, actor.shL, '左肘应挂在左肩');
  assert.ok(actor.slots.every(slot => slot.userData.part === 'num' || players.HUMAN_PARTS[slot.userData.part]));
  players.poseHuman(actor, .1, 1, 4);
  assert.notEqual(actor.knL.rotation.z, 0);
});

test('施工室内有两名戴安全帽的工人，工装色可替换', async () => {
  const { createWorker } = await import('../src/venue/scene-kit.js');
  const a = createWorker({ clothing: '#de6e25', helmet: '#e9bc4d' });
  const b = createWorker({ clothing: '#486075', helmet: '#edf3ff' });
  const find = (actor, name) => actor.root.getObjectByName(name);
  assert.notEqual(find(a, 'torso').material.color.getHex(), find(b, 'torso').material.color.getHex());
  assert.notEqual(find(a, 'helmet').material.color.getHex(), find(b, 'helmet').material.color.getHex());
  a.update(.1, 1, 0);
  assert.ok(find(a, 'head').getWorldPosition(find(a, 'head').position.clone()).y > 1);
});

test('施工牌翻译由场所 ID 和开放配置驱动', async () => {
  const { constructionLines } = await import('../src/venue/construction.js');
  const translate = (key, vars) => [key, vars?.n].filter(value => value != null).join(':');
  assert.deepEqual(constructionLines('mint', { dataKey: 'venueData_mint', phase: 3 }, translate), [
    'cityConstruction', 'cityPlace_mint', 'venueData_mint', 'venueOpens:3',
  ]);
  assert.deepEqual(constructionLines('fx', { dataKey: 'venueData_fx', phase: 6 }, translate), [
    'cityConstruction', 'cityPlace_fx', 'venueData_fx', 'venueOpens:6',
  ]);
});
