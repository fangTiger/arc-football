import assert from 'node:assert/strict';
import test from 'node:test';
import { createDrive, indexRoads } from '../src/world/roam/drive.js';

const east = Math.PI / 2;
const road = (pts, w = 10) => ({ pts, w, cls: 1 });
const advance = (drive, frames, steer = 0, boost = false) => {
  for (let i = 0; i < frames; i++) drive.update(1 / 60, 1, steer, boost);
};

function start(main, branch, point) {
  const drive = createDrive(indexRoads([main, branch]), [], () => Infinity);
  drive.reset({ point, heading: east, y: 0, road: main });
  return drive;
}

test('沿当前道路驶过斜岔口时，不追随较近的侧向路段', () => {
  const main = road([[-120, 0], [0, 0], [120, 0]], 18);
  const branch = road([[0, 0], [72, 36]]);
  const drive = start(main, branch, [-5, 5.5]);
  advance(drive, 210);
  assert.ok(drive.point[0] > 55, `应继续沿主路向东，实际 ${drive.point}`);
  assert.ok(Math.abs(drive.point[1]) < 1, `车辆应回到原车道，实际 ${drive.point}`);
});

const stem = road([[-180, 0], [-14, 0], [0, 0]]);
const crossbar = road([[0, -120], [0, 120]]);

test('加速抵近丁字路口时，松开方向键就停在路口前等待', () => {
  const drive = start(stem, crossbar, [-163, 0]);
  advance(drive, 420, 0, true);
  assert.ok(drive.point[0] > -12 && drive.point[0] < -1, `应停在路口前，实际 ${drive.point}`);
  assert.ok(Math.abs(drive.point[1]) < .15);
  assert.ok(Math.abs(drive.heading - east) < .02, '停车等待时保留直行朝向');
  assert.equal(drive.speed, 0);
  assert.equal(drive.junction?.left, true);
  assert.equal(drive.junction?.right, true);
  const at = [...drive.point];
  advance(drive, 120);
  assert.deepEqual(drive.point, at);
});

for (const [name, steer] of [['左', -1], ['右', 1]]) {
  test(`提前按住${name}键时，经过丁字路口顺滑转入对应道路`, () => {
    const drive = start(stem, crossbar, [-22, 0]);
    advance(drive, 28, steer);
    assert.ok(Math.abs(drive.point[1]) < .75, `转向应等到路口附近，实际 ${drive.point}`);
    advance(drive, 210, steer);
    assert.ok(Math.abs(drive.point[0]) < 3, `应留在转入的道路内，实际 ${drive.point}`);
    assert.ok(drive.point[1] * steer > 22, `应进入${name}侧分支，实际 ${drive.point}`);
    assert.equal(drive.junction, null);
  });
}

test('十字路口有直行道时仍保留主动选择分支的能力', () => {
  const through = road([[-180, 0], [120, 0]]);
  const drive = start(through, crossbar, [-22, 0]);
  advance(drive, 235, 1);
  assert.ok(Math.abs(drive.point[0]) < 3 && drive.point[1] > 22, `应在分支中心线附近向右行驶，实际 ${drive.point}`);
});

test('飞行落地沿道路继续行驶，吸附点不冒充场所站点', () => {
  const main = road([[-120, 0], [120, 0]], 18);
  const drive = start(main, crossbar, [-65, 0]);
  drive.land({ point: [-72, 0], y: 0, road: main, heading: east }, 28);
  assert.equal(drive.near, null);
  assert.ok(drive.speed > 0 && drive.speed <= 22);
  advance(drive, 24);
  assert.ok(drive.point[0] > -65 && Math.abs(drive.point[1]) < .1);
});
