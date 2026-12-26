// 比赛场写实层：动作选择、座位布局、素材体积与原场景部件接管。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { actionOf, diveClip, gaitOf, sidelinePlan } from '../src/render/match/squad.js';
import { cornerReach, ROW_D, ROWS, seatPlan, STANDS } from '../src/render/match/crowd.js';

const player = extra => ({ act: null, actT: 0, actSide: 1, kickAt: 9, celebrate: 0, celebrateKind: 0, guard: false, root: { rotation: { y: 0 } }, ...extra });

test('步态随速度提高，分界处不来回切换', () => {
  assert.deepEqual([0, 1, 2.4, 4, 7].map(speed => gaitOf(speed, 'stand')), ['stand', 'walk', 'jog', 'run', 'sprint']);
  // 同一速度下，正在跑的人继续跑，慢跑的人继续慢跑
  assert.equal(gaitOf(3, 'run'), 'run');
  assert.equal(gaitOf(3, 'jog'), 'jog');
});

test('扑救优先于踢球，踢球优先于庆祝和准备', () => {
  assert.match(actionOf(player({ act: 'dive', actT: .3, kickAt: .1 }), 0, 'stand').use, /^dive[LR]$/);
  assert.equal(actionOf(player({ kickAt: .1, celebrate: 1 }), 0, 'stand').use, 'kick');
  assert.equal(actionOf(player({ celebrate: 1, celebrateKind: 2 }), 3, 'jog').use, 'raise');
  assert.equal(actionOf(player({ guard: true }), 0, 'stand').use, 'ready');
  assert.equal(actionOf(player(), 3, 'jog').use, 'jog');
});

test('两端门将扑向同一侧时，左右动作相反', () => {
  assert.notEqual(diveClip(0, 1), diveClip(Math.PI, 1));
  assert.notEqual(diveClip(0, 1), diveClip(0, -1));
});

test('看台坐满、人数受限且四角没有空缺', () => {
  const seats = seatPlan();
  assert.ok(seats.length > 9000 && seats.length <= 30000, `人数 ${seats.length}`);
  for (const [sx, sz] of [[-1, -1], [1, -1]]) {
    const corner = seats.filter(({ x, z }) => x * sx > 66 && z * sz > 45);
    assert.ok(corner.length > 150, `角落 ${sx},${sz} 只有 ${corner.length} 人`);
  }
  // 观众不进入球场和跑道
  assert.ok(seats.every(({ x, z }) => Math.abs(x) > 65.9 || Math.abs(z) > 44.9));
});

test('相邻看台每一排在对角线上首尾相接', () => {
  const long = STANDS[0], end = STANDS[2];
  for (let row = 0; row < ROWS; row++) {
    assert.ok(Math.abs(long.len / 2 + cornerReach(long, row) - (66 + row * ROW_D)) < 1e-9);
    assert.ok(Math.abs(end.len / 2 + cornerReach(end, row) - (45 + row * ROW_D)) < 1e-9);
  }
});

test('场边人员都在边线之外', () => {
  const plan = sidelinePlan();
  assert.ok(plan.some(({ sub }) => sub) && plan.some(({ sub }) => !sub));
  assert.ok(plan.every(({ x, z }) => Math.abs(x) > 52.5 || Math.abs(z) > 34));
});

test('素材齐全且总体积不超过 2.6 MB', () => {
  const dir = new URL('../public/assets/match/', import.meta.url), files = readdirSync(dir);
  for (const name of ['players.pack', 'players.json', 'player-0.webp', 'player-1.webp', 'player-0-n.webp', 'player-1-n.webp', 'player-faces.webp', 'crowd.webp', 'crowd-mask.webp', 'grass.webp', 'grass-n.webp', 'LICENSE.txt']) assert.ok(files.includes(name), `缺少 ${name}`);
  const total = files.reduce((sum, name) => sum + statSync(new URL(name, dir)).size, 0);
  assert.ok(total <= 2.6 * 1024 * 1024, `${total} 字节`);
  const { clips } = JSON.parse(readFileSync(new URL('players.json', dir)));
const names = clips.map(({ use }) => use);
  for (const name of ['stand', 'walk', 'jog', 'run', 'sprint', 'kick', 'ready', 'joy', 'raise', 'diveL', 'diveR', 'cheer', 'sit']) assert.ok(names.includes(name), `缺少动作 ${name}`);
});

test('写实层只在进场后动态加载，首页和总览不引用', () => {
  const scene = readFileSync(new URL('../src/scenes/stadium.js', import.meta.url), 'utf8');
  assert.match(scene, /import\('\.\.\/render\/match\/index\.js'\)/);
  assert.doesNotMatch(scene, /^import .*render\/match/m);
});
