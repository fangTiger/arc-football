import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { TRANSFER_TOPIC, USDC } from '../src/config.js';

const state = page => page.evaluate(() => window.__debug.minigame());
const phase = (page, expected) => page.waitForFunction(value => window.__debug?.minigame()?.phase === value, expected);
const dispatch = (page, name, detail) => page.evaluate(({ name, detail }) =>
  window.dispatchEvent(new CustomEvent('bridge:e2e-' + name, { detail })), { name, detail });
const viewport = { width: 1440, height: 900 };
const openBridge = (open, page) => open(page, 'play.html?play=bridge-hold&lang=zh&seed=713');

async function shot(page, filename) {
  const dir = process.env.CITY_BRIDGE_SHOTS;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, filename + '.png'), animations: 'disabled' });
}

function whaleFixture(method, params) {
  if (method !== 'eth_getLogs') return;
  const [filter] = params;
  if (![filter.address].flat().includes(USDC) || ![filter.topics?.[0]].flat().includes(TRANSFER_TOPIC)) return [];
  const word = n => '0x' + n.toString(16).padStart(64, '0');
  const hex = n => '0x' + n.toString(16);
  const now = Math.floor(Date.now() / 1000);
  return Array.from({ length: 16 }, (_, i) => ({
    address: USDC, topics: [TRANSFER_TOPIC, word(1), word(2)],
    transactionHash: word(300 + i), logIndex: hex(i), blockNumber: hex(241 + i),
    blockTimestamp: hex(now - 15 + i), data: word((i === 15 ? 250_000 : 51 + i) * 1_000_000),
  })).filter(log => Number(log.blockNumber) >= Number(filter.fromBlock)
    && Number(log.blockNumber) <= Number(filter.toBlock));
}

export async function testBridgeHold({ test, open, settled, log }) {
  await test('守桥人：新标签直接开局、暂停、结算与再来一局', async page => {
    await page.context().addInitScript(() => {
      // 游戏厅里的预览框是沙盒页面，不允许访问本地存储
      try { localStorage.setItem('arc-minigame-best:bridge-hold', '999999'); } catch { return; }
      if (location.pathname.endsWith('/play.html')) {
        const seeded = new URL(location.href);
        seeded.searchParams.set('seed', '713');
        history.replaceState(null, '', seeded);
      }
    });
    await open(page, '?place=arcade&lang=zh');
    await settled(page, 'arcade');
    const shell = page.locator('[data-venue=arcade]');
    await shell.getByRole('button', { name: /守桥人/ }).click();
    await page.waitForFunction(() => window.__debug.venue('arcade').framed === 'bridge-hold');
    const [game] = await Promise.all([
      page.waitForEvent('popup', { timeout: 6000 }),
      shell.getByRole('button', { name: '开始玩 →' }).click(),
    ]);
    await game.waitForURL(url => url.searchParams.get('play') === 'bridge-hold');
    await phase(game, 'playing');
    assert.equal(await game.evaluate(() => window.opener === null), true);
    assert.equal((await state(game)).seed, 713);
    await game.locator('.bridge-controls').waitFor();
    await game.waitForFunction(() => window.__debug.minigame().time > .8);
    assert.equal((await state(game)).source, 'offline');
    await game.keyboard.down('a');
    await game.waitForFunction(() => window.__debug.minigame().x < -1);
    await game.keyboard.up('a');
    await game.keyboard.press('Escape');
    await phase(game, 'paused');
    await game.locator('.bridge-card kbd').filter({ hasText: '自动射击' }).waitFor();
    const mute = game.locator('.bridge-card').getByRole('button', { name: /静音/ });
    const muteBefore = await mute.innerText();
    await mute.click();
    assert.notEqual(await mute.innerText(), muteBefore);
    await game.getByRole('button', { name: '继续', exact: true }).click();
    await phase(game, 'playing');
    await dispatch(game, 'step', 415);
    await dispatch(game, 'finish');
    await phase(game, 'over');
    const result = await state(game);
    assert.ok(result.score > 0);
    assert.equal(result.gap, result.best - result.score);
    await game.getByText('本机最高分', { exact: true }).waitFor();
    await game.getByText(/^离最高分还差 /).waitFor();
    await shot(game, 'result');
    await game.keyboard.press('Enter');
    await phase(game, 'playing');
    const retry = await state(game);
    assert.ok(retry.score < 5 && retry.weapon === 0 && retry.coins === 7);
    await dispatch(game, 'finish');
    await phase(game, 'over');
    await Promise.all([
      game.waitForEvent('close'),
      game.locator('.bridge-card').getByRole('button', { name: '返回游戏厅', exact: true }).click(),
    ]);
    await settled(page, 'arcade');
    await page.waitForFunction(() => window.__debug.venue('arcade').framed === null);
  }, { viewport });

  await test('守桥人：主网模拟鲸鱼标注真实金额，高档怪潮帧时间观测', async page => {
    await page.addInitScript(() => {
      window.__bridgeCaptureClock = true;
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        if (this.canvas.classList.contains('bridge-labels') && / USDC$/.test(text)) window.__bridgeWhaleLabel = text;
        return fillText.call(this, text, ...args);
      };
    });
    await open(page, 'play.html?play=bridge-hold&lang=zh&net=mainnet&seed=713');
    await phase(page, 'playing');
    await page.waitForFunction(() => window.__debug.minigame().transfers >= 10);
    await dispatch(page, 'capture', { at: 2.55 });
    const warning = await state(page);
    assert.ok(warning.warning > 0 && warning.boss === null);
    await page.locator('.bridge-notice[data-cue="warning"]').filter({ hasText: '鲸鱼来袭' }).waitFor();
    await shot(page, 'whale-warning');
    await dispatch(page, 'capture', { at: 4.64 });
    await page.waitForFunction(() => window.__bridgeWhaleLabel === '250,000 USDC');
    await shot(page, 'whale-roar');
    await dispatch(page, 'resume');
    await page.waitForFunction(() => window.__debug.minigame().boss?.amount === 250000
      && window.__bridgeWhaleLabel === '250,000 USDC'
      && window.__debug.minigame().boss?.attack === 'hover');
    const whale = await state(page);
    assert.ok(Math.abs(whale.boss.z / 58 - .4) <= .025);
    assert.ok(whale.render.whaleWidthRatio >= .60, '鲸鱼屏幕宽度 / 同深度桥宽：' + whale.render.whaleWidthRatio);
    log('守桥人：鲸鱼中景投影', { distance: whale.boss.z, widthRatio: whale.render.whaleWidthRatio });
    await shot(page, 'whale');
    // 补给夹具撑过鲸鱼阶段，再从正式局中段开始记录高负载帧。
    await dispatch(page, 'stress');
    await dispatch(page, 'step', 1220);
    await phase(page, 'playing');
    await dispatch(page, 'stress');
    await page.waitForFunction(() => {
      const value = window.__debug.minigame();
      return value.frame.samples >= 150 && value.enemies >= 170 && value.shots >= 200;
    });
    const perf = await state(page);
    assert.equal(perf.render.quality, 'high');
    assert.equal(perf.source, 'live');
    log('守桥人：1440×900 高档帧率观测', { ...perf.frame, enemies: perf.enemies, shots: perf.shots, ...perf.render });
    await shot(page, 'wave');
    assert.ok(perf.frame.p95 <= 20, '高档帧时间 p95 超过 20 ms：' + perf.frame.p95);
  }, { viewport, respond: whaleFixture });

  if (process.env.CITY_BRIDGE_SHOTS) {
    await test('守桥人：开局、夜行怪特写与宽屏截图', async page => {
      await page.addInitScript(() => { window.__bridgeCaptureClock = true; });
      await openBridge(open, page);
      await phase(page, 'playing');
      await dispatch(page, 'capture', { at: 0 });
      await shot(page, 'opening-first-frame');
      await dispatch(page, 'capture', { at: .5 });
      await page.getByText('守住！', { exact: true }).waitFor();
      await shot(page, 'opening-00.5s');
      await dispatch(page, 'capture', { at: 2 });
      await page.locator('.bridge-opening').waitFor({ state: 'hidden' });
      assert.equal((await state(page)).render.threatShade, 0);
      await shot(page, 'opening-02s');
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForFunction(() => document.querySelector('.bridge-labels')?.width === 1280);
      await shot(page, 'opening-02s-1280x720');
      await page.setViewportSize(viewport);
      await page.waitForFunction(() => document.querySelector('.bridge-labels')?.width === 1440);
      for (const [filename, kind, z, at, x] of [
        ['lunge', 'scout', 6.5, 2.32, 2.15],
        ['brute', 'brute', 9.5, 2.81, .6],
        ['bomb-ignition', 'bomb', 11, 3.06, 3.3],
        ['guardian-roar', 'boss', 28, 3.70, 0],
      ]) {
        await dispatch(page, 'capture', { at, kind, z, x });
        const run = await state(page);
        if (filename === 'lunge') assert.ok(run.threat > 0 && run.render.threatShade > 0);
        if (filename === 'guardian-roar') assert.equal(run.boss?.kind, 'boss');
        await shot(page, filename);
      }
      await dispatch(page, 'capture', { closeup: true });
      const closeup = await state(page);
      assert.equal(closeup.enemies, 3);
      assert.equal(closeup.render.threatShade, 0);
      await shot(page, 'monsters-closeup');
    }, { viewport });
  }

  await test('守桥人：自然局 3、15、30、60 秒截图与 1280×720 构图', async page => {
    await openBridge(open, page);
    await phase(page, 'playing');
    let key, peakCombo = 0, peakCoins = 0, peakCalls = 0;
    let current = await state(page);
    const wallStart = Date.now();

    try {
      for (const seconds of [3, 15, 30, 60]) {
        while (current.time < seconds) {
          assert.equal(current.phase, 'playing', '自然局在 ' + current.time.toFixed(2) + ' 秒结束');
          assert.ok(Date.now() - wallStart < 105_000, '自然局截图超时');
          let target = 0;
          if (current.gate?.z < 8) {
            const options = current.gate.options;
            const coins = options.findIndex(({ kind, value }) => kind === 'coins' && value > 0);
            const bonus = coins < 0 ? options.findIndex(({ kind, value }) => kind === 'rate' ? value >= 1 : value > 0) : coins;
            target = bonus === 0 ? -2.1 : 2.1;
          }
          const error = target - current.x;
          const next = Math.abs(error) < .75 ? undefined : error < 0 ? 'a' : 'd';
          if (key !== next) {
            if (key) await page.keyboard.up(key);
            key = next;
            if (key) await page.keyboard.down(key);
          }
          const latest = current.time;
          await page.waitForFunction(previous => {
            const run = window.__debug.minigame();
            return run.phase !== 'playing' || run.time >= previous + .064;
          }, latest);
          current = await state(page);
          peakCombo = Math.max(peakCombo, current.combo);
          peakCoins = Math.max(peakCoins, current.coins);
          peakCalls = Math.max(peakCalls, current.render.calls);
        }
        assert.ok(current.time < seconds + .7, seconds + ' 秒截图超出采样窗口');
        assert.ok(current.render.teacherY >= .75, 'U 老师超出画面下方四分之一');
        assert.ok(current.render.soldiers <= 60 && current.render.damageLabels <= 12);
        if (seconds === 3) assert.ok(current.kills >= 3);
        if (seconds === 30) assert.ok(current.weapon >= 1 && peakCoins >= 10 && peakCombo >= 10);
        await shot(page, 'natural-' + String(seconds).padStart(2, '0') + 's');
        log('守桥人：自然局 ' + seconds + ' 秒', current);
      }
      assert.ok(peakCalls <= 60, '桥面和视觉效果绘制调用数超出预算');
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForFunction(() => document.querySelector('.bridge-labels')?.width === 1280
        && window.__debug.minigame().render.teacherY >= .75);
      await shot(page, 'natural-1280x720');
    } finally {
      if (key) await page.keyboard.up(key);
    }
  }, { viewport });

}
