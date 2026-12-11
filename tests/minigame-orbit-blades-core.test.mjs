import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { steer, steerPointer } from './helpers/orbit-steer.mjs';
import { heldPointerMotion } from '../src/minigames/orbit-blades/input.js';
import { COPY } from '../src/minigames/orbit-blades/copy.js';
import { arenaScore, createArena, decide, orbitRadius, STEP, transferReward } from '../src/minigames/orbit-blades/core.js';
import { createBestScore } from '../src/minigames/shared/best-score.js';

test('飞刀夜巷：刀刀抵消使双方各落一把', () => {
  const game = createArena(17);
  game.start();
  const [one, two] = game.actors;
  two.active = true;
  for (const actor of game.actors.slice(2)) actor.active = false;
  one.knives = two.knives = 1;
  one.x = one.z = two.z = 0;
  two.x = orbitRadius(1) * 2;
  one.angle = 0;
  two.angle = Math.PI;
  const before = game.dropCount;
  game.collide();
  assert.equal(one.knives, 0);
  assert.equal(two.knives, 0);
  assert.equal(game.dropCount, before + 2);
});

test('飞刀夜巷：飞刀碰身体会爆出对手全部飞刀并计一次击败', () => {
  const game = createArena(17);
  game.start();
  const [one, two] = game.actors;
  for (const actor of game.actors.slice(2)) actor.active = false;
  one.knives = 5;
  one.x = one.z = two.z = one.angle = two.angle = 0;
  two.x = orbitRadius(5);
  two.knives = 2;
  const before = game.dropCount;
  game.collide();
  assert.equal(two.active, false);
  assert.equal(game.kills, 1);
  assert.equal(game.dropCount, before + 2);
});

test('飞刀夜巷：三种性格按威胁、距离与刀数选目标', () => {
  const actor = { x: 0, z: 0, knives: 3, active: true };
  const strong = { x: 4, z: 0, knives: 8, active: true };
  const weak = { x: -6, z: 0, knives: 1, active: true };
  const actors = [actor, strong, weak], intent = {};
  decide(actor, actors, [], 0, 'timid', intent);
  assert.equal(intent.x, -1);
  decide(actor, actors, [], 0, 'aggressive', intent);
  assert.equal(intent.x, 1);
  strong.x = 22;
  decide(actor, actors, [], 0, 'hunter', intent);
  assert.equal(intent.x, -1);
});

test('飞刀夜巷：档位边界产出普通、成捆与刀雨补给', () => {
  assert.equal(transferReward(1), 1);
  assert.equal(transferReward(99_999), 1);
  assert.equal(transferReward(100_000), 7);
  assert.equal(transferReward(999_999), 7);
  assert.equal(transferReward(1_000_000), 64);
  assert.equal(transferReward(10_000_000), 96);
});

test('飞刀夜巷：四刀直接开局，三秒内强敌逼近且附近有弱敌和散刀', () => {
  const game = createArena(17);
  game.start();
  const [player, threat, weak] = game.actors;
  assert.equal(game.phase, 'playing');
  assert.equal(player.knives, 4);
  assert.ok(threat.knives >= 7 && threat.knives <= 9);
  assert.ok(weak.knives >= 2 && weak.knives <= 3);
  assert.ok(Math.hypot(weak.x, weak.z) < 9);
  assert.ok(game.drops.slice(0, game.dropCount).filter(drop => Math.hypot(drop.x, drop.z) < 5).length >= 3);
  const distance = () => Math.hypot(threat.x - player.x, threat.z - player.z);
  assert.ok(distance() > 12);
  for (let i = 0; i < 180; i++) game.step(0, 0);
  assert.equal(game.phase, 'playing');
  assert.ok(threat.active && threat.knives > player.knives && distance() < 8);
});

test('飞刀夜巷：有种子的离线序列可复现，重开清空本局状态', () => {
  function play(game) {
    game.start();
    for (let i = 0; i < 900; i++) game.step(0, 0, i === 0, true);
    return [game.time, game.peak, game.dropCount, game.drops[0].x];
  }
  const game = createArena(42);
  const baseline = play(game);
  assert.deepEqual(play(createArena(42)), baseline);
  game.kills = 3;
  game.finish();
  assert.equal(game.phase, 'over');
  assert.ok(game.score >= 750);
  game.start();
  assert.equal(game.time, 0);
  assert.equal(game.kills, 0);
  assert.equal(game.cooldown, 0);
  assert.equal(game.player.knives, 4);
  assert.equal(game.actors.filter(actor => actor.active).length, 13);
  assert.ok(Math.abs(STEP - 1 / 60) < Number.EPSILON);
});

test('飞刀夜巷：计分取整，本机纪录保留差距', () => {
  const record = createBestScore('orbit-blades-test');
  assert.equal(arenaScore(10.5, 8, 2), 986);
  assert.deepEqual(record.submit(986), { best: 986, isNew: true, gap: 0 });
  assert.deepEqual(record.submit(900), { best: 986, isNew: false, gap: 86 });
});

test('飞刀夜巷：常规掉落上限会合并成刀捆，拾取会计入多把', () => {
  const game = createArena(42);
  game.start();
  for (const actor of game.actors.slice(1)) actor.active = false;
  game.cluster(0, 0, 420, 0);
  assert.ok(game.dropCount <= 144);
  assert.ok(game.drops.slice(0, game.dropCount).some(drop => drop.count > 1));
  const events = [];
  const pickup = createArena(42, (type, x, z, count) => {
    if (type === 'pickup') events.push(count);
  });
  pickup.start();
  pickup.cluster(0, 0, 420, 0);
  for (let i = 0; i < 35; i++) pickup.step(0, 0, false, false);
  assert.ok(events.some(count => count > 1));
});

test('飞刀夜巷：站定时刀环扫到落刀便认领并计数，吸附随后完成', () => {
  const pickups = [];
  const game = createArena(17, (type, x, z, count) => {
    if (type === 'pickup') pickups.push(count);
  });
  game.start();
  const { player } = game;
  for (const drop of game.drops.slice(0, game.dropCount)) drop.x = 40;
  for (const actor of game.actors.slice(1)) actor.active = false;
  const index = game.dropCount;
  game.cluster(orbitRadius(player.knives) - .1, 0, 1, 0);
  const drop = game.drops[index];
  const initialX = drop.x;
  const before = player.knives;
  game.step(0, 0);
  assert.ok(drop.owner === player, '刀环范围内的地面刀应在一步内被玩家认领');
  assert.equal(player.knives, before + 1);
  assert.deepEqual(pickups, [1]);
  game.step(0, 0);
  assert.ok(drop.x < initialX, '认领后应快速吸向玩家');
  for (let i = 0; i < 5; i++) game.step(0, 0);
  assert.equal(player.knives, before + 1);
  assert.deepEqual(pickups, [1]);
  assert.ok(!game.drops.slice(0, game.dropCount).includes(drop));
});

test('飞刀夜巷：AI 只在两单位内认领落刀', () => {
  const game = createArena(17);
  game.start();
  const ai = game.actors[4];
  ai.x = 20;
  ai.z = 0;
  ai.intent.x = ai.intent.z = 0;
  ai.rethink = 10;
  const index = game.dropCount;
  game.cluster(22.05, 0, 1, 0);
  game.cluster(18.05, 0, 1, 0);
  const [outside, inside] = game.drops.slice(index, index + 2);
  game.step(0, 0);
  assert.ok(outside.owner !== ai, '超过两单位的刀不能被这名 AI 认领');
  assert.ok(inside.owner === ai, '两单位以内的刀应能被这名 AI 认领');
});

test('飞刀夜巷：按住指针在 70px 达到满速且 16px 内保持静止', () => {
  const center = { x: 400, y: 400 };
  const motion = {};
  heldPointerMotion({ x: 400, y: 330, held: true }, center, motion);
  assert.equal(Math.hypot(motion.x, motion.z), 1);
  heldPointerMotion({ x: 416, y: 400, held: true }, center, motion);
  assert.equal(Math.hypot(motion.x, motion.z), 0);
});

test('飞刀夜巷：持有 30 把刀时玩家的满速至少为 12', () => {
  const game = createArena(17);
  game.start();
  for (const drop of game.drops.slice(0, game.dropCount)) drop.x = 40;
  for (const actor of game.actors.slice(1)) actor.active = false;
  game.player.knives = 30;
  for (let i = 0; i < 6; i++) game.step(-1, 0);
  assert.equal(game.player.knives, 30);
  assert.ok(Math.hypot(game.player.vx, game.player.vz) >= 12);
});

test('飞刀夜巷：转账刀捆在落地当步即可认领并计数', () => {
  const pickups = [];
  const game = createArena(17, (type, x, z, count) => {
    if (type === 'pickup') pickups.push(count);
  });
  game.start();
  const index = game.dropCount;
  game.transfer(100_000);
  const bundle = game.drops[index];
  const { player } = game;
  player.x = bundle.x;
  player.z = bundle.z;
  player.shield = 10;
  for (let i = 0; i < 29; i++) game.step(0, 0);
  assert.ok(bundle.height > 0 && !bundle.owner, '空中刀捆不可提前认领');
  const before = player.knives;
  game.step(0, 0);
  assert.equal(bundle.height, 0);
  assert.ok(bundle.owner === player, '刀捆落地后应立即认领');
  assert.equal(player.knives, before + 7);
  assert.ok(pickups.includes(7));
});

test('飞刀夜巷：四刀开局的一次冲刺推进约 6 至 7 单位', () => {
  const game = createArena(17);
  game.start();
  for (let i = 0; i < 12; i++) game.step(1, 0, i === 0);
  assert.ok(game.player.x >= 6 && game.player.x <= 7);
  const dashSpeed = game.player.vx;
  game.step(1, 0);
  assert.ok(game.player.vx < dashSpeed, '0.2 秒后应退出冲刺');
});

test('飞刀夜巷：鲸鱼刀雨可暂时超出常规上限，并在六秒内收束', () => {
  const game = createArena(17);
  game.start();
  game.cluster(20, 20, 400);
  game.transfer(10_000_000);
  assert.ok(game.dropCount > 144 && game.dropCount <= 240);
  game.player.shield = 7;
  for (let i = 0; i < 359; i++) game.step(0, 0, false, false);
  assert.ok(game.dropCount <= 144);
});

test('飞刀夜巷：名牌按相对刀数显示红绿，平手保持中性', async () => {
  const { rivalLabelColor } = await import('../src/minigames/orbit-blades/feedback.js');
  assert.equal(rivalLabelColor(9, 8), '#ffa3b8');
  assert.equal(rivalLabelColor(7, 8), '#8df2b0');
  assert.equal(rivalLabelColor(8, 8), '#e4edf8');
});

test('飞刀夜巷：慢动作平滑降速和回弹，连续击败时缩放保持连续', async () => {
  const { createSlowMotion } = await import('../src/minigames/orbit-blades/feedback.js');
  const slow = createSlowMotion();
  assert.equal(slow.advance(0), 1);
  slow.trigger();
  assert.equal(slow.advance(0), 1);
  assert.ok(slow.advance(.045) > .45);
  assert.ok(Math.abs(slow.advance(.045) - .45) < 1e-6);
  const recovering = slow.advance(.1);
  assert.ok(recovering > .45 && recovering < 1);
  slow.trigger();
  assert.equal(slow.advance(0), recovering);
  assert.equal(slow.advance(.35), 1);
});

test('飞刀夜巷：地面满额时出局仍向多个方向爆刀', () => {
  const game = createArena(17);
  game.start();
  const [player, target] = game.actors;
  game.cluster(target.x, target.z, 144, 2);
  target.knives = 12;
  const amount = () => game.drops.slice(0, game.dropCount).reduce((count, drop) => count + drop.count, 0);
  const before = amount();
  game.hit(player, target);
  const launched = game.drops.slice(0, game.dropCount).filter(drop => drop.scatter && drop.wait > 0);
  assert.equal(game.dropCount, 144);
  assert.equal(amount(), before + 12);
  assert.ok(launched.length >= 4);
  assert.ok(launched.some(drop => drop.vx > 0) && launched.some(drop => drop.vx < 0));
});

test('飞刀夜巷：固定种子自然局有持续的目视对手与近身交锋', t => {
  const game = createArena(12);
  const camera = new PerspectiveCamera(34, 1440 / 900, .1, 180);
  const projected = new Vector3();
  const inside = new Set();
  const entries = [];
  let visibleFrames = 0, target, followX = 0, followZ = 0, zoom = 1;
  const motion = { x: 0, z: 0 };
  function project(x, z) {
    projected.set(x, 0, z).project(camera);
    return { x: (1 + projected.x) * 720, y: (1 - projected.y) * 450 };
  }
  function followPlayer() {
    const follow = 1 - Math.exp(-STEP * 9);
    followX += (player.x + player.vx * .16 - followX) * follow;
    followZ += (player.z + player.vz * .16 - followZ) * follow;
    zoom += (1 + Math.min(.4, Math.max(0, player.knives - 4) * .0055) - zoom) * follow;
    const tilt = 55 * Math.PI / 180, distance = 37 * zoom;
    camera.position.set(followX, distance * Math.sin(tilt), followZ + distance * Math.cos(tilt));
    camera.lookAt(followX, 0, followZ);
    camera.updateMatrixWorld();
  }
  game.start();
  const { player } = game;
  followPlayer();
  let cursor;
  for (const actor of game.actors.slice(1)) {
    if (actor.active && Math.hypot(actor.x - player.x, actor.z - player.z) <= 12) inside.add(actor.id);
  }
  for (let frame = 0; frame < 3600; frame++) {
    if (frame % 6 === 0) {
      target = steer({ actors: game.actors.filter(actor => actor.active),
        drops: game.drops.slice(0, game.dropCount).filter(drop => drop.wait <= 0 && !drop.owner) });
      cursor = steerPointer(project(player.x, player.z), project(target.x, target.z));
    }
    heldPointerMotion(cursor, project(player.x, player.z), motion);
    game.step(motion.x, motion.z, target.dash && frame % 6 === 0);
    assert.equal(game.phase, 'playing', '自然局在 ' + game.time.toFixed(2) + ' 秒出局，附近 ' + JSON.stringify(game.actors
      .slice(1).filter(actor => actor.active && Math.hypot(actor.x - player.x, actor.z - player.z) < 12)
      .map(actor => [actor.id, actor.knives, Math.hypot(actor.x - player.x, actor.z - player.z).toFixed(1)])));

    followPlayer();

    let visible = 0;
    for (const actor of game.actors.slice(1)) {
      const close = actor.active && Math.hypot(actor.x - player.x, actor.z - player.z) <= 12;
      if (close && !inside.has(actor.id)) entries.push(game.time);
      if (close) inside.add(actor.id);
      else inside.delete(actor.id);
      if (!actor.active) continue;
      projected.set(actor.x, 1, actor.z).project(camera);
      if (Math.abs(projected.x) <= 1.08 && Math.abs(projected.y) <= 1.08 && Math.abs(projected.z) <= 1) visible++;
    }
    if (visible >= 2) visibleFrames++;
  }
  const times = [0, ...entries, game.time];
  const longest = Math.max(...times.slice(1).map((time, i) => time - times[i]));
  const ratio = visibleFrames / 3600;
  const metrics = '双对手可见率 ' + (ratio * 100).toFixed(1) + '%，最长接近间隔 ' + longest.toFixed(2) + ' 秒';
  t.diagnostic(metrics);
  assert.ok(ratio >= .7, metrics);
  assert.ok(longest <= 10, metrics);
});

test('飞刀夜巷：正式局补位在视野外 25 到 45 单位', () => {
  for (const [x, z] of [[0, 0], [58, 58], [-58, -58], [0, 47]]) {
    const game = createArena(17);
    game.start();
    const { player } = game;
    player.x = x;
    player.z = z;
    player.knives = 54;
    player.shield = 1;
    for (const actor of game.actors.slice(1)) actor.shield = 1;
    const camera = new PerspectiveCamera(42, 1, .1, 180);
    const distance = 37 * (1 + (player.knives - 4) * .0055), tilt = 55 * Math.PI / 180;
    camera.position.set(x, distance * Math.sin(tilt), z + distance * Math.cos(tilt));
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    const rival = game.actors[6];
    for (let i = 0; i < 8; i++) {
      rival.active = false;
      game.step(0, 0);
      const range = Math.hypot(rival.x - x, rival.z - z);
      assert.ok(rival.active && range >= 25 && range <= 45, '补位距离 ' + range);
      const point = new Vector3(rival.x, 1, rival.z).project(camera);
      assert.ok(Math.abs(point.y) > 1.08, '补位应在镜头纵向边缘外');
    }
  }
});

test('飞刀夜巷：主提示排队，视野外箭头区分可追与危险', async () => {
  const feedback = await import('../src/minigames/orbit-blades/feedback.js');
  assert.equal(typeof feedback.createAnnouncements, 'function', '主提示需要独立队列');
  const queue = feedback.createAnnouncements();
  queue.push({ kind: 'wave', duration: 100 });
  queue.push({ kind: 'whale', duration: 200 });
  assert.equal(queue.advance(0).kind, 'wave');
  assert.equal(queue.advance(99).kind, 'wave');
  assert.equal(queue.advance(100).kind, 'whale');
  assert.equal(queue.advance(299).kind, 'whale');
  assert.equal(queue.advance(300), undefined);
  queue.push({ kind: 'quiet', duration: 100 });
  queue.reset();
  assert.equal(queue.advance(300), undefined);

  assert.equal(feedback.edgeRivalColor(9, 8, 21, -1, 1.2, 0), '#ffa3b8');
  assert.equal(feedback.edgeRivalColor(7, 8, 21, -1, 1.2, 0), '#8df2b0');
  assert.equal(feedback.edgeRivalColor(8, 8, 21, -1, 1.2, 0), undefined);
  assert.equal(feedback.edgeRivalColor(9, 8, 21, 1, 1.2, 0), undefined);
  assert.equal(feedback.edgeRivalColor(9, 8, 21, -1, .5, 0), undefined);
  assert.equal(feedback.edgeRivalColor(9, 8, 34, -1, 1.2, 0), undefined);
  assert.equal(COPY.zh.quiet, '补给来了！');
  assert.equal(COPY.en.quiet, 'Supply drop!');
});


test('飞刀夜巷：开局横幅与操作提示跟随本局时间，暂停和快进后不重播', async () => {
  const { createAnnouncements, showRoundControls } = await import('../src/minigames/orbit-blades/feedback.js');
  const notices = createAnnouncements();
  const fight = { kind: 'fight', duration: 800 };
  const game = createArena(17, type => {
    if (type === 'start') notices.startRound(fight);
  });
  const banner = () => notices.advance(game.time * 1000);
  game.start();
  assert.ok(banner() === fight);
  assert.equal(showRoundControls(game), true);
  for (let i = 0; i < 30; i++) game.step(0, 0);
  game.phase = 'paused';
  assert.equal(showRoundControls(game), false);
  game.step(0, 0);
  assert.ok(banner() === fight);
  assert.ok(Math.abs(notices.elapsed(game.time * 1000) - 500) < 1);
  game.phase = 'playing';
  for (let i = 0; i < 30; i++) game.step(0, 0);
  assert.equal(banner(), undefined);
  assert.equal(showRoundControls(game), true);
  game.player.shield = 45;
  for (let i = 0; i < Math.ceil(37.2 / STEP) + 1; i++) game.step(0, 0);
  assert.ok(game.time >= 38.2);
  assert.equal(banner(), undefined);
  assert.equal(showRoundControls(game), false);
  game.start();
  assert.ok(banner() === fight);
  assert.equal(showRoundControls(game), true);
  game.player.shield = 45;
  for (let i = 0; i <= 5 / STEP; i++) game.step(0, 0);
  assert.equal(showRoundControls(game), false);
});

test('飞刀夜巷：高刀数的双层刀环保留间隙并收短拖尾', async () => {
  const { bladeRing } = await import('../src/minigames/orbit-blades/scene.js');
  assert.equal(bladeRing(20)[1], undefined);
  for (let count = 21; count <= 54; count++) {
    const rings = bladeRing(count);
    assert.equal(rings.length, 2);
    assert.equal(rings[0].count + rings[1].count, count);
    assert.equal(rings[0].radius, orbitRadius(count));
    assert.ok(rings[0].radius - rings[1].radius > .6);
    for (const ring of rings) {
      const gap = 2 * ring.radius * Math.sin(ring.spacing / 2) - 1.88 * 1.01 * ring.size;
      assert.ok(gap >= .2, '刀数 ' + count + ' 的同层刀刃应留有空隙');
      assert.ok(ring.trailLength < .6 && ring.trailBrightness < .35);
    }
  }
});

test('飞刀夜巷：光标静止悬停时多步模拟后原地不动，松开左键平滑停下', () => {
  const game = createArena(17);
  game.start();
  const { player } = game;
  const pointer = { x: 620, y: 600, held: false };
  const center = { x: 400, y: 400 };
  const motion = { x: 0, z: 0 };
  function tick() {
    heldPointerMotion(pointer, center, motion);
    game.step(motion.x, motion.z);
  }
  for (let i = 0; i < 90; i++) tick();
  assert.equal(player.x, 0);
  assert.equal(player.z, 0);
  pointer.held = true;
  tick();
  const firstSpeed = player.vx;
  for (let i = 0; i < 5; i++) tick();
  assert.ok(firstSpeed > 0 && player.vx > firstSpeed);
  assert.ok(player.z > 0);
  pointer.held = false;
  const releaseX = player.x;
  tick();
  assert.ok(player.x > releaseX && player.vx > 0);
  for (let i = 0; i < 11; i++) tick();
  assert.equal(player.vx, 0);
  assert.equal(player.vz, 0);
  const stoppedX = player.x;
  tick();
  assert.equal(player.x, stoppedX);
  assert.equal(player.prevX, stoppedX);
  assert.ok(player.prevAngle !== player.angle);
});

test('飞刀夜巷：插值保留上一步位置，新散刀从出生点开始绘制', async () => {
  const { renderAngle } = await import('../src/minigames/orbit-blades/core.js');
  const game = createArena(17);
  game.start();
  const { player } = game;
  const firstX = player.x;
  player.angle = Math.PI * 2 - .01;
  game.step(1, 0);
  assert.equal(player.prevX, firstX);
  assert.ok(player.x > player.prevX);
  assert.ok(renderAngle(player, .5) > Math.PI * 2 - .01);
  const target = game.actors[2];
  const before = game.dropCount;
  game.hit(player, target);
  const spawned = game.drops[before];
  assert.equal(spawned.prevX, target.x);
  assert.equal(spawned.prevZ, target.z);
  assert.equal(spawned.prevHeight, spawned.height);
  const x = spawned.x;
  game.step(0, 0);
  assert.equal(spawned.prevX, x);
});
