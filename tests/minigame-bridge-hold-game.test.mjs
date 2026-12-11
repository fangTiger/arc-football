import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBestScore } from '../src/minigames/shared/best-score.js';
import { createGame } from '../src/minigames/bridge-hold/game.js';
import * as rules from '../src/minigames/bridge-hold/rules.js';

test('守桥人：直接开局、暂停、结算和再来一局', () => {
  const game = createGame({ seed: 3, record: createBestScore('bridge-test-flow') });
  assert.equal(game.phase, 'playing');
  const scouts = () => game.enemies.items.slice(0, game.enemies.count).filter(enemy => enemy.kind === 'scout');
  assert.ok(scouts().filter(enemy => enemy.z >= 22).length >= 3);
  while (game.time < 2) game.step();
  assert.ok(scouts().filter(enemy => enemy.born === 0 && enemy.z >= 30).length >= 4, '第二秒仍能看到远处成群跟进的怪物');
  game.restart();
  game.step();
  assert.ok(game.shots.count > 0);
  game.togglePause();
  const distance = game.distance;
  game.step();
  assert.equal(game.distance, distance);
  game.togglePause();
  for (let i = 0; i < 45; i++) game.step();
  game.spawn('bomb', 0, 0);
  game.spawn('bomb', 0, 0);
  game.step();
  assert.equal(game.phase, 'over');
  assert.ok(game.result.isNew);
  const high = game.score;
  game.restart();
  assert.equal(game.phase, 'playing');
  assert.deepEqual([game.distance, game.kills, game.coins, game.weapon, game.shots.count], [0, 0, 7, 0, 0]);
  game.finish();
  assert.equal(game.result.gap, high);
});

test('守桥人：固定步长保留队伍、怪物、箱、门和子弹的上一位置', () => {
  const game = createGame();
  game.move(4);
  const enemy = game.spawn('scout', 2, 52);
  const crate = game.spawn('crate', 4, 30);
  game.step();
  assert.equal(game.prevX, 0);
  assert.equal(enemy.prevZ, 52);
  assert.equal(crate.prevZ, 30);
  assert.equal(game.gate.prevZ, 21);
  assert.equal(game.shots.items[0].renderZ, .4);
  const x = game.x, z = enemy.z;
  game.step();
  assert.equal(game.prevX, x);
  assert.equal(enemy.prevZ, z);
});

test('守桥人：怪物进入前方两成视距时低吼，多只逼近有心跳', () => {
  const cues = [];
  const game = createGame({ emit: type => cues.push(type) });
  game.enemies.clear();
  game.spawn('crate', 0, 5, 1000);
  const brute = game.spawn('brute', 4, 12, 1000);
  const bomb = game.spawn('bomb', 5, 12, 1000);
  game.step();
  assert.equal(game.threat, 0);
  brute.z = bomb.z = 11;
  game.step();
  assert.equal(game.threat, 2);
  assert.ok(cues.includes('growl') && cues.includes('heartbeat'));
  for (let i = 0; i < 20; i++) game.step();
  assert.equal(cues.filter(type => type === 'growl').length, 1);
  assert.equal(cues.filter(type => type === 'heartbeat').length, 1);
  game.enemies.clear();
  game.step();
  assert.equal(game.threat, 0);
});

test('守桥人：红边按最近活怪距离渐变，清场半秒内归零', () => {
  const game = createGame();
  game.enemies.clear();
  game.spawn('crate', 0, 1);
  game.spawn('scout', 0, -1);
  const fallen = game.spawn('brute', 0, 2);
  fallen.hp = 0;
  const enemy = game.spawn('scout', 0, rules.THREAT_LINE + 1);
  assert.equal(rules.threatVignette(game.enemies, 1, 0, .1), 0);
  enemy.z = 1;
  const entering = rules.threatVignette(game.enemies, .2, 0, .1);
  const near = rules.threatVignette(game.enemies, 1, 0, .1);
  assert.ok(entering > 0 && near > entering && near <= .64);
  game.enemies.clear();
  assert.ok(rules.threatVignette(game.enemies, 1, near, .1) < near);
  let opacity = near;
  for (let i = 0; i < 30; i++) opacity = rules.threatVignette(game.enemies, 1, opacity, rules.STEP);
  assert.equal(opacity, 0);
});

test('守桥人：加成门接近队伍时渐隐，穿过时完全透明', () => {
  const far = rules.gateVisibility(18);
  const near = rules.gateVisibility(3);
  assert.ok(far === 1 && near > 0 && near < .4);
  assert.equal(rules.gateVisibility(0), 0);
  assert.equal(rules.gateVisibility(-2), 0);
});

test('守桥人：过门、枪弹命中补给箱和自爆怪范围伤害', () => {
  const game = createGame({ seed: 3 });
  game.move(-3);
  for (let i = 0; i < 180; i++) game.step();
  assert.ok(game.coins >= 10);
  game.spawn('crate', game.x, 2, 1);
  for (let i = 0; i < 35; i++) game.step();
  assert.ok(game.weapon > 0);
  game.spawn('brute', game.x + 2, 4, 25);
  game.spawn('bomb', game.x, 4, 1);
  const kills = game.kills;
  for (let i = 0; i < 30; i++) game.step();
  assert.ok(game.kills >= kills + 2);
});

test('守桥人：鲸鱼事件和 Boss 掉落，炸到队伍多人退出', () => {
  const game = createGame({ seed: 8 });
  game.offerWhale({ key: 'fixture', amount: 250_000 });
  for (let i = 0; i < 241; i++) game.step();
  assert.equal(game.boss.amount, 250_000);
  game.boss.hp = 1;
  game.boss.z = 8;
  for (let i = 0; i < 45; i++) game.step();
  assert.ok(game.coins > 7);
  assert.ok(game.score >= 500);
  const coins = game.coins;
  game.spawn('bomb', 0, 0);
  game.step();
  assert.equal(game.coins, coins - 4);
});

test('守桥人：穿透弹能打中重叠目标且每个目标只计一次', () => {
  const game = createGame({ seed: 1 });
  game.enemies.clear();
  game.coins = 1;
  game.pierce = 8;
  const front = game.spawn('brute', 0, 4, 1000);
  const back = game.spawn('brute', 0, 4.1, 1000);
  for (let i = 0; i < 13; i++) game.step();
  assert.deepEqual([front.hp, back.hp], [998, 998]);
});

test('守桥人：同目标伤害合并、普通命中过滤与 12 个数字上限', async () => {
  const { createDamageLabels } = await import('../src/minigames/bridge-hold/rules.js');
  const numbers = createDamageLabels();
  numbers.hit(1, 'scout', 3, false, 0, 4);
  numbers.hit(2, 'bomb', 3, false, 0, 4);
  assert.equal(numbers.count, 0);
  numbers.hit(1, 'scout', 4, true, 0, 4);
  for (let id = 2; id <= 15; id++) numbers.hit(id, 'brute', 3, false, 0, 4);
  numbers.hit(1, 'scout', 2, false, 1, 3);
  assert.equal(numbers.count, 12);
  assert.deepEqual([numbers.items[0].damage, numbers.items[0].x, numbers.items[0].z], [6, 1, 3]);
  numbers.advance(1);
  assert.equal(numbers.count, 0);
});

test('守桥人：肉盾有独立体型和血量，自爆怪进入冲刺距离后加速', async () => {
  const { ENEMIES, STEP } = await import('../src/minigames/bridge-hold/rules.js');
  assert.ok(ENEMIES.brute.hp >= ENEMIES.scout.hp * 8);
  assert.ok(ENEMIES.brute.radius >= ENEMIES.scout.radius * 1.45);
  assert.ok(ENEMIES.bomb.loss > ENEMIES.brute.loss);
  const game = createGame();
  const near = game.spawn('bomb', 5, 11);
  const far = game.spawn('bomb', 5, 28);
  game.step();
  assert.ok((11 - near.z) / STEP > near.speed * 1.3);
  assert.ok(Math.abs((28 - far.z) / STEP - far.speed) < 1e-8);
});

test('守桥人：鲸鱼预警提前 1.5 秒且暂停期间不倒计时', () => {
  const events = [];
  const game = createGame({ emit: type => events.push(type) });
  game.offerWhale({ key: 'warning', amount: 250_000 });
  while (game.time < 2.6) game.step();
  assert.equal(events.filter(event => event === 'warning').length, 1);
  assert.equal(game.boss, null);
  const until = game.whaleWarningUntil;
  assert.ok(Math.abs(until - 4) < 1 / 60);
  game.togglePause();
  for (let i = 0; i < 120; i++) game.step();
  assert.equal(game.whaleWarningUntil, until);
  game.togglePause();
  while (game.time < until - .03) game.step();
  assert.equal(game.boss, null);
  while (game.time < until + .017) game.step();
  assert.equal(game.boss.amount, 250_000);
  assert.equal(game.whaleWarningUntil, 0);
});

test('守桥人：正式局三秒内可清首波，三十秒内增兵、升级并扫掉密集怪潮', () => {
  const game = createGame({ seed: 713 });
  while (game.time < 1.65) game.step();
  game.move(-2.35);
  while (game.time < 3) game.step();
  assert.ok(game.kills >= 3);
  assert.ok(game.coins >= 10);
  game.move(0);
  let peakCombo = game.combo;
  while (game.time < 30 && game.phase === 'playing') {
    game.step();
    peakCombo = Math.max(peakCombo, game.combo);
  }
  assert.ok(game.weapon >= 1);
  assert.ok(peakCombo >= 10);
});

test('守桥人：多档队伍火力的普通怪击杀中位数落在中景', () => {
  const viewDistance = 58;
  for (const [coins, weapon, fireRate, damage] of [[7, 0, 1, 0], [14, 1, 1.25, 0], [34, 3, 1.55, 2]]) {
    const distances = [];
    const game = createGame({ seed: 713, emit(type, x, z, kind) {
      if (type === 'kill' && game.time >= 5 && ['scout', 'brute', 'bomb'].includes(kind)) distances.push(z);
    } });
    while (game.time < 34 && game.phase === 'playing') {
      Object.assign(game, { coins, weapon, fireRate, damage });
      game.step();
    }
    assert.ok(game.time >= 34, coins + ' 人档提前结束');
    distances.sort((a, b) => a - b);
    const middle = Math.floor(distances.length / 2);
    const median = distances.length % 2 ? distances[middle] : (distances[middle - 1] + distances[middle]) / 2;
    assert.ok(distances.length >= 12, '击杀样本不足：' + distances.length);
    assert.ok(median >= viewDistance * .35 && median <= viewDistance * .55,
      coins + ' 人、武器 ' + weapon + ' 的击杀距离中位数为 ' + median);
  }
});

test('守桥人：远处护盾只结算蓝光，推进到中景后掉血', () => {
  const events = [];
  const game = createGame({ emit: type => events.push(type) });
  game.enemies.clear();
  const enemy = game.spawn('brute', 0, 46, 1000);
  while (game.time < 2) game.step();
  assert.equal(enemy.hp, 1000);
  assert.ok(events.includes('shield'));
  while (game.time < 5) game.step();
  assert.ok(enemy.hp < 1000);
});

test('守桥人：鲸鱼与锁链守卫在中景驻停，周期性冲撞并造成减员', () => {
  for (const kind of ['whale', 'boss']) {
    const events = [];
    const game = createGame({ emit: (type, x, z, foe) => events.push([type, foe]) });
    game.coins = 70;
    const boss = game.spawn(kind, 0, 49, 100_000);
    while (game.time < 2) game.step();
    assert.ok(Math.abs(boss.z / 58 - .4) < .025, kind + ' 驻停距离 ' + boss.z);
    for (let i = 0; i < 13 * 60; i++) game.step();
    assert.ok(events.filter(([type, foe]) => type === 'charge' && foe === kind).length >= 2);
    assert.ok(events.some(([type, foe]) => type === 'hurt' && foe === kind));
    if (kind === 'whale') assert.ok(events.filter(([type]) => type === 'summon').length >= 2);
  }
});

test('守桥人：鲸鱼预警抢占升级提示，Boss 提示结束后续播升级', () => {
  const game = createGame();
  while (game.time < 1.7) game.step();
  game.spawn('crate', 0, 4, 1);
  while (game.time < 2.45) game.step();
  assert.equal(game.notice, 'upgrade');
  game.offerWhale({ key: 'queue', amount: 250_000 });
  while (game.time < 2.55) game.step();
  assert.equal(game.notice, 'warning');
  while (game.time < 4.05) game.step();
  assert.equal(game.notice, 'whale');
  while (game.time < 7.05) game.step();
  assert.equal(game.notice, 'upgrade');
});

test('守桥人：前段自然怪潮有肉盾从雾中推进至中景', () => {
  const game = createGame({ seed: 713 });
  while (game.time < 15 && game.phase === 'playing') {
    const options = game.gate?.options;
    const soldiers = options?.findIndex(({ kind, value }) => kind === 'coins' && value > 0);
    game.move(game.gate?.z < 8 && soldiers >= 0 ? (soldiers === 0 ? -2.1 : 2.1) : 0);
    game.step();
  }
  const nearBrutes = game.enemies.items.slice(0, game.enemies.count)
    .filter(enemy => enemy.kind === 'brute' && enemy.z > 0 && enemy.z <= 58 * .5);
  assert.ok(nearBrutes.length >= 2, '15 秒时应有至少两只肉盾推进至中景');
});
