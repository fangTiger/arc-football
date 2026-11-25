import test from 'node:test';
import assert from 'node:assert/strict';

const load = () => import('../src/render/pose.js');
const state = (extra = {}) => ({ phase: 0, act: null, actT: 0, actDur: 0.42, celebrate: 0, idleSeed: 2, ...extra });
test('姿态模块可独立加载且相同输入确定', async () => {
  const { computePose } = await load();
  assert.deepEqual(computePose(state(), .016, 2, 5, {}), computePose(state(), .016, 2, 5, {}));
});
test('全部动作在连续采样和极端速度下保持有限且关节范围合理', async () => {
  const { computePose } = await load();
  for (const extra of [{}, { act: 'kick' }, { act: 'dive', actDur: 1.1, actSide: -1 }, ...[0, 1, 2].map(celebrateKind => ({ celebrate: 3, celebrateKind }))]) {
    for (const speed of [0, .2, 3, 7, 100]) {
      const p = state(extra);
      for (let i = 0; i < 300; i++) {
        const pose = computePose(p, 1 / 60, i / 60, speed, { keeper: true, ballNear: true, acceleration: 20, turnRate: -40, ballYaw: 4 });
        for (const [key, value] of Object.entries(pose)) { assert.ok(Number.isFinite(value), key); assert.ok(Math.abs(value) <= Math.PI, `${key}: ${value}`); }
        assert.ok(pose.knL <= 0 && pose.knL >= -1.6); assert.ok(Math.abs(pose.neckYaw) <= .9);
      }
    }
  }
});
test('跑速提高时相位频率、摆臂和屈肘增加，骨盆胸部反向', async () => {
  const { computePose } = await load();
  const slow = state(), fast = state();
  const a = computePose(slow, .1, 0, 2, {}), b = computePose(fast, .1, 0, 7, {});
  assert.ok(fast.phase > slow.phase); assert.ok(b.elL > a.elL); assert.ok(b.hipYaw * b.chestYaw < 0);
});
test('庆祝三类姿态不同且种类限制在 0–2', async () => {
  const { computePose } = await load();
  const poses = [0, 1, 2].map(celebrateKind => computePose(state({ celebrate: 3, celebrateKind }), .016, .2, 0, {}));
  assert.equal(new Set(poses.map(p => p.shXL)).size, 3); assert.equal(poses[2].bodyY, 0);
  const p = state({ celebrate: 3, celebrateKind: 9 }); computePose(p, .016, 0, 0, {}); assert.ok(p.celebrateKind >= 0 && p.celebrateKind <= 2);
});
test('踢球有后摆、前踢和回收；门将准备压低重心', async () => {
  const { computePose } = await load();
  const kick = u => computePose(state({ act: 'kick', actT: u * .42 }), 0, 0, 0, {});
  assert.ok(kick(.29).hpR < -.7); assert.ok(kick(.55).hpR > 1.2); assert.ok(Math.abs(kick(.99).hpR) < .1);
  const ready = computePose(state(), .016, 0, 0, { keeper: true, ballNear: true }); assert.equal(ready.knL, -.5); assert.ok(ready.bodyY < 0);
});
