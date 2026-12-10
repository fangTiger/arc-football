import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { TRANSFER_TOPIC, USDC } from '../src/config.js';
import { steer } from './helpers/orbit-steer.mjs';

const state = page => page.evaluate(() => window.__debug.minigame());
const wait = (page, phase) => page.waitForFunction(phase => window.__debug?.minigame()?.phase === phase, phase);
const action = (page, detail) => page.evaluate(detail => {
  window.dispatchEvent(new CustomEvent('orbit:e2e', { detail }));
}, detail);
const word = n => '0x' + n.toString(16).padStart(64, '0');

async function shot(page, name, seconds) {
  // 截图等较低频率的 HUD 同步，避免画面已到目标秒数而计时器仍显示上一秒。
  if (seconds !== undefined) await page.waitForFunction(seconds => {
    const [minutes, remainder] = (document.querySelector('.orbit-stats strong')?.textContent ?? '').split(':').map(Number);
    return minutes * 60 + remainder >= seconds;
  }, seconds);
  if (!process.env.CITY_ORBIT_SHOTS) return;
  await mkdir(process.env.CITY_ORBIT_SHOTS, { recursive: true });
  await page.screenshot({ path: join(process.env.CITY_ORBIT_SHOTS, name + '.png') });
}

export async function testOrbitBlades({ test, open, settled, log }) {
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

  await test('飞刀夜巷：独立标签、无失败练习、重开与返回游戏厅', async page => {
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
    await wait(game, 'intro');
    await shot(game, '01-intro');
    await game.getByRole('button', { name: '进入练习', exact: true }).click();
    await wait(game, 'practice');
    assert.equal((await state(game)).ai, 2);
    await action(game, 'hit');
    await game.getByText('躲开刀比你多的人！', { exact: true }).waitFor();
    assert.equal((await state(game)).phase, 'practice');
    await shot(game, '02-practice');
    await action(game, 'practice');
    await wait(game, 'playing');
    assert.ok((await state(game)).ai >= 12);
    await game.keyboard.press('KeyP');
    await wait(game, 'paused');
    await game.getByRole('button', { name: '继续', exact: true }).click();
    await wait(game, 'playing');
    await game.keyboard.press('Space');
    await game.waitForFunction(() => window.__debug.minigame().cooldown > 0);
    await action(game, 'midgame');
    await game.waitForFunction(() => {
      const current = window.__debug.minigame();
      return current.wave >= 1 && current.drops >= 130;
    });
    await shot(game, '03-dense', 38);
    assert.equal((await state(game)).offline, true);
    whale = true;
    await action(game, 'poll');
    await game.waitForFunction(() => window.__debug.minigame().rains >= 1, undefined, { timeout: 15000 });
    await game.getByText('鲸鱼刀雨', { exact: true }).waitFor();
    await shot(game, '04-whale');
    await action(game, 'finish');
    await wait(game, 'over');
    await game.getByText(/本机最高分/).waitFor();
    await game.getByText(/离最高分还差 [\d,]+/).waitFor();
    await shot(game, '05-result');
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
  }, { respond });

  await test('飞刀夜巷：1440×900 高档帧率观测', async page => {
    await page.addInitScript(() => {
      try { localStorage.setItem('arc-orbit-intro', 'seen'); } catch { /* 忽略 */ }
    });
    await open(page, '?place=arcade&lang=zh&net=mainnet');
    await settled(page, 'arcade');
    await page.goto(new URL('play.html?play=orbit-blades&lang=zh&seed=41&quality=high', page.url()).href);
    await wait(page, 'playing');
    await action(page, 'dense');
    await page.waitForFunction(() => window.__debug.minigame().frame.samples >= 105);
    const snapshot = await state(page);
    log('飞刀夜巷高档 ' + JSON.stringify({ frame: snapshot.frame, render: snapshot.render, drops: snapshot.drops }));
    assert.ok(snapshot.frame.p95 <= 20, '飞刀夜巷高档 p95 = ' + snapshot.frame.p95 + 'ms');
  }, { viewport: { width: 1440, height: 900 }, respond: () => undefined });

  await test('飞刀夜巷：1440×900 自然局 3、15、30、60 秒构图', page =>
    naturalRound(page, open, log, [[3, '06-natural-03s'], [15, '07-natural-15s'], [30, '08-natural-30s'], [60, '09-natural-60s']]),
  { viewport: { width: 1440, height: 900 } });

  await test('飞刀夜巷：1280×720 自然局构图', page =>
    naturalRound(page, open, log, [[3, '10-natural-1280x720']]),
  { viewport: { width: 1280, height: 720 } });

}

async function naturalRound(page, open, log, shots) {
  await page.addInitScript(() => {
    try { localStorage.setItem('arc-orbit-intro', 'seen'); } catch { /* 忽略 */ }
  });
  await open(page, 'play.html?play=orbit-blades&lang=zh&seed=12&quality=high');
  await wait(page, 'playing');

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
      const point = await page.evaluate(target => window.__orbitScreen(target), target);
      await page.mouse.move(point.x, point.y);
      if (target.dash && current.cooldown === 0) await page.keyboard.press('Space');
      await page.waitForTimeout(90);
    }
  }
}
