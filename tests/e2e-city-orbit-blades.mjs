import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { TRANSFER_TOPIC, USDC } from '../src/config.js';
import { steer, steerPointer } from './helpers/orbit-steer.mjs';

const high = { viewport: { width: 1440, height: 900 } };
const play = seed => 'play.html?play=orbit-blades&lang=zh&seed=' + seed + '&quality=high';
const state = page => page.evaluate(() => window.__debug.minigame());
const wait = (page, phase) => page.waitForFunction(phase => window.__debug?.minigame()?.phase === phase, phase);
const waitTime = (page, seconds) => page.waitForFunction(seconds => window.__debug?.minigame()?.time >= seconds, seconds);
const action = (page, detail) => page.evaluate(detail => {
  window.dispatchEvent(new CustomEvent('orbit:e2e', { detail }));
}, detail);
const word = n => '0x' + n.toString(16).padStart(64, '0');

async function shot(page, name, seconds) {
  if (!process.env.CITY_ORBIT_SHOTS) return;
  // 截图等较低频率的 HUD 同步，避免画面已到目标秒数而计时器仍显示上一秒。
  if (seconds !== undefined) await page.waitForFunction(seconds => {
    const [minutes, remainder] = (document.querySelector('.orbit-stats strong')?.textContent ?? '').split(':').map(Number);
    return minutes * 60 + remainder >= seconds;
  }, seconds);
  await page.screenshot({ path: join(process.env.CITY_ORBIT_SHOTS, name + '.png') });
}

export async function testOrbitBlades({ test, open, settled, log }) {
  if (process.env.CITY_ORBIT_SHOTS) await mkdir(process.env.CITY_ORBIT_SHOTS, { recursive: true });
  let whale = false;
  const respond = (method, params) => {
    if (method === 'eth_blockNumber') return whale ? '0x101' : '0x100';
    if (method !== 'eth_getLogs') return;
    const [filter] = params;
    if (whale && Number(filter.fromBlock) <= 257 && Number(filter.toBlock) >= 257
      && [filter.address].flat().includes(USDC) && [filter.topics?.[0]].flat().includes(TRANSFER_TOPIC)) {
      return [{ address: USDC, topics: [TRANSFER_TOPIC, word(0x3a4f000000000000000000000000000000009c2en), word(2)],
        transactionHash: word(912), data: word(10_000_000n * 1_000_000n), blockNumber: '0x101', logIndex: '0x0' }];
    }
    return [];
  };

  await test('飞刀夜巷：独立标签直接开局、重开与返回游戏厅', async page => {
    await page.context().addInitScript(() => {
      // 空白页等不透明来源的文档不允许访问存储，跳过即可。
      try { localStorage.setItem('arc-minigame-best:orbit-blades', '999999'); } catch { /* 忽略 */ }
      const open = window.open;
      window.open = function (url, ...args) {
        const target = new URL(url, location.href);
        if (target.searchParams.get('play') === 'orbit-blades') target.searchParams.set('seed', '17');
        return open.call(this, target.href, ...args);
      };
    });
    await open(page, '?place=arcade&lang=zh&net=mainnet');
    await settled(page, 'arcade');
    const original = page.url();
    const shell = page.locator('[data-venue=arcade]');
    await shell.locator('.venue-feed-row').filter({ hasText: '飞刀夜巷' }).click();
    await page.waitForFunction(() => window.__debug.venue('arcade').framed === 'orbit-blades');
    const [game] = await Promise.all([
      page.waitForEvent('popup', { timeout: 6000 }),
      shell.getByRole('button', { name: '开始玩 →', exact: true }).click(),
    ]);
    const errors = [];
    game.on('pageerror', error => errors.push(error.message));
    await game.waitForURL(url => url.searchParams.get('play') === 'orbit-blades');
    await wait(game, 'playing');
    assert.ok((await state(game)).ai >= 12);
    await game.keyboard.press('KeyP');
    await wait(game, 'paused');
    await game.locator('.orbit-panel').getByText('按住鼠标移动 · 空格/右键冲刺 · Esc 暂停', { exact: true }).waitFor();
    await game.getByRole('button', { name: '继续', exact: true }).click();
    await wait(game, 'playing');
    await game.keyboard.press('Space');
    await game.waitForFunction(() => window.__debug.minigame().cooldown > 0);
    await action(game, 'midgame');
    await game.waitForFunction(() => {
      const current = window.__debug.minigame();
      return current.wave >= 1 && current.drops >= 130;
    });
    await shot(game, '09-dense', 38);
    assert.equal(await game.getByText('开打！', { exact: true }).isVisible(), false);
    assert.equal(await game.locator('.orbit-controls').isVisible(), false);
    assert.equal((await state(game)).offline, true);
    whale = true;
    await action(game, 'poll');
    await game.waitForFunction(() => window.__debug.minigame().rains >= 1, undefined, { timeout: 15000 });
    await game.getByText('鲸鱼刀雨', { exact: true }).waitFor();
    await shot(game, '10-whale');
    await action(game, 'finish');
    await wait(game, 'over');
    await game.getByText(/本机最高分/).waitFor();
    await game.getByText(/离最高分还差 [\d,]+/).waitFor();
    await shot(game, '11-result');
    await game.keyboard.press('Enter');
    await wait(game, 'playing');
    const restart = await state(game);
    assert.equal(restart.kills, 0);
    assert.ok(restart.time < 0.5);
    await action(game, 'finish');
    await wait(game, 'over');
    const closed = game.waitForEvent('close');
    await game.locator('.orbit-panel').getByRole('button', { name: '返回游戏厅', exact: true }).click();
    await closed;
    assert.equal(page.url(), original);
    assert.deepEqual(errors, []);
  }, { ...high, respond });

  await test('飞刀夜巷：1440×900 高档帧率观测', async page => {
    await open(page, play(41));
    await wait(page, 'playing');
    await action(page, 'dense');
    await page.waitForFunction(() => window.__debug.minigame().frame.samples >= 105);
    const snapshot = await state(page);
    log('飞刀夜巷高档 ' + JSON.stringify({ frame: snapshot.frame, render: snapshot.render, drops: snapshot.drops }));
    assert.ok(snapshot.frame.p95 <= 20, '飞刀夜巷高档 p95 = ' + snapshot.frame.p95 + 'ms');
  }, high);

  await test('飞刀夜巷：1440×900 开打、追兵逼近与按住操控', async page => {
    await opening(page, open, true);
    const start = await state(page);
    const point = await page.evaluate(() => window.__orbitScreen({ x: 0, z: 0 }));
    await page.mouse.move(point.x + 220, point.y - 130);
    await waitTime(page, start.time + .2);
    const hovering = await state(page);
    const hover = hovering.tactics.actors[0];
    assert.equal(hover.x, start.tactics.actors[0].x);
    assert.equal(hover.z, start.tactics.actors[0].z);
    await page.mouse.down();
    await waitTime(page, hovering.time + .28);
    await page.mouse.up();
    const moving = await state(page);
    assert.ok(moving.tactics.actors[0].x > hover.x + 1, '左键按住后应向右移动');
    await waitTime(page, moving.time + .23);
    const stopped = (await state(page)).tactics.actors[0];
    assert.equal(stopped.vx, 0);
    assert.equal(stopped.vz, 0);
  }, high);

  await test('飞刀夜巷：1440×900 连续撞刀与击败帧率观测', async page => {
    await open(page, play(41));
    await wait(page, 'playing');
    await page.keyboard.press('Shift');
    const before = await state(page);
    await action(page, 'combat');
    await page.waitForFunction(() => window.__debug.minigame()?.combat?.samples >= 1, undefined, { timeout: 15000, polling: 150 });
    const snapshot = await state(page);
    log('飞刀夜巷高档连续交锋前后一秒 ' + JSON.stringify({ frame: snapshot.combat, render: snapshot.render,
      clashes: snapshot.clashes - before.clashes, kills: snapshot.kills - before.kills }));
    assert.ok(snapshot.clashes >= before.clashes + 5 && snapshot.kills >= before.kills + 5, '应实际触发五次撞刀及击败');
    assert.ok(snapshot.combat.samples >= 105, '交锋前后采样帧数 ' + snapshot.combat.samples);
    assert.ok(snapshot.combat.p95 <= 20, '连续交锋 p95 = ' + snapshot.combat.p95 + 'ms');

    if (process.env.CITY_ORBIT_SHOTS) {
      await open(page, play(17));
      await waitTime(page, .94);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await impactShot(page, 'clash', 'clashes', '04-clash');
      await impactShot(page, 'defeat', 'kills', '05-defeat');
      await action(page, 'double');
      await page.getByText('双杀！', { exact: true }).waitFor();
      await shot(page, '06-double-ko');
    }
  }, high);

  await test('飞刀夜巷：1440×900 自然局 3、15、30、60 秒构图', async page => {
    // 正式局开局即有追兵，浏览器里的脚本玩家按 75ms 左右的节奏操作，偶尔会被击败；
    // 这条用例只看构图，所以提前出局时换一个种子重开，最多尝试三局。
    const shots = [[3, '07-natural-03s'], [15, '08-natural-15s'], [30, '12-natural-30s'], [60, '13-natural-60s']];
    for (let attempt = 0; ; attempt++) {
      try {
        await naturalRound(page, open, log, shots, 12 + attempt);
        return;
      } catch (error) {
        if (attempt >= 2 || !String(error?.message).includes('提前结束')) throw error;
        log('飞刀夜巷自然局第 ' + (attempt + 1) + ' 局提前出局，换种子重开：' + error.message);
      }
    }
  }, high);

  await test('飞刀夜巷：1280×720 自然局构图', page => opening(page, open, false),
    { viewport: { width: 1280, height: 720 } });
}

async function impactShot(page, detail, counter, filename) {
  const before = (await state(page))[counter];
  await page.evaluate(detail => {
    window.dispatchEvent(new CustomEvent('orbit:e2e', { detail }));
    return new Promise(resolve => requestAnimationFrame(resolve));
  }, detail);
  await shot(page, filename);
  assert.ok((await state(page))[counter] > before, '截图时应已触发交锋');
}

async function opening(page, open, fullSize) {
  await open(page, play(17));
  await wait(page, 'playing');
  await waitTime(page, .48);
  await page.getByText('开打！', { exact: true }).waitFor({ timeout: 1200 });
  if (fullSize) await shot(page, '01-fight-500ms');
  await waitTime(page, 3);
  const current = await state(page);
  const [player, pursuer] = current.tactics.actors;
  assert.equal(current.phase, 'playing');
  assert.ok(pursuer.knives > player.knives && Math.hypot(pursuer.x - player.x, pursuer.z - player.z) < 8);
  assert.ok(current.visibleRivals >= 1);
  assert.equal(await page.locator('.orbit-danger-active').count(), 1);
  await shot(page, fullSize ? '02-pursuer-03s' : '14-start-03s-1280x720');
  if (fullSize) await shot(page, '03-danger-vignette');
}

async function naturalRound(page, open, log, shots, seed = 12) {
  await open(page, play(seed));
  await wait(page, 'playing');
  const first = (await state(page)).tactics.actors[0];
  const center = await page.evaluate(player => window.__orbitScreen(player), first);
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  try {
    for (const [seconds, name] of shots) {
      const deadline = Date.now() + (seconds + 15) * 1000;
      for (;;) {
        const current = await state(page);
        assert.equal(current.phase, 'playing', '自然局在 ' + current.time.toFixed(2) + ' 秒提前结束');
        if (current.time >= seconds) {
          assert.ok(current.render.calls <= 38, '绘制调用 ' + current.render.calls);
          log('飞刀夜巷自然局 ' + name + ' ' + JSON.stringify({
            time: current.time.toFixed(2), knives: current.knives, kills: current.kills,
            visibleRivals: current.visibleRivals, render: current.render,
          }));
          await shot(page, name, seconds);
          break;
        }
        assert.ok(Date.now() < deadline, '自然局未达到 ' + seconds + ' 秒');
        const target = steer(current.tactics);
        const player = current.tactics.actors[0];
        const [screenPlayer, screenTarget] = await page.evaluate(points => points.map(window.__orbitScreen), [player, target]);
        const point = steerPointer(screenPlayer, screenTarget);
        await page.mouse.move(point.x, point.y);
        if (target.dash && current.cooldown === 0) await page.keyboard.press('Space');
        await page.waitForTimeout(75);
      }
    }
  } finally {
    await page.mouse.up();
  }
}
