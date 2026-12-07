import assert from 'node:assert/strict';
import { NETS, TRANSFER_TOPIC, USDC, USDC_NATIVE_LOG } from '../src/config.js';

const debug = page => page.evaluate(() => window.__debug.minigame());
const waitPhase = (page, phase) => page.waitForFunction(phase => window.__debug.minigame()?.phase === phase, phase);
const dialog = page => page.locator('dialog.minigame');

function transfers(count) {
  const hex = n => '0x' + n.toString(16);
  const word = n => '0x' + n.toString(16).padStart(64, '0');
  const now = Math.floor(Date.now() / 1000);
  return Array.from({ length: count }, (_, i) => ({
    address: USDC, topics: [TRANSFER_TOPIC, word(1), word(2)],
    transactionHash: word(i + 100), logIndex: hex(i), blockNumber: hex(246 + Math.floor(i * 11 / count)),
    blockTimestamp: hex(now - count + i),
    data: word((i === 0 ? 250_000 : 1 + i % 80) * 1_000_000),
  }));
}

function fixture(count, refill = false) {
  const logs = transfers(count);
  const calls = [];
  return {
    calls,
    respond(method, params) {
      if (method === 'eth_getLogs' || method === 'eth_blockNumber') calls.push({ method, params });
      if (method !== 'eth_getLogs') return;
      const [filter] = params;
      if (![filter.address].flat().includes(USDC) || ![filter.topics?.[0]].flat().includes(TRANSFER_TOPIC)) return;
      if ((Number(filter.fromBlock) < 246) !== refill) return [];
      return logs.filter(log => Number(log.blockNumber) >= Number(filter.fromBlock)
        && Number(log.blockNumber) <= Number(filter.toBlock));
    },
  };
}

export async function testBeat({ test, open, settled, budget, log, shot }) {
  async function cabinet(page, language = 'zh') {
    await open(page, '?place=arcade&capture&lang=' + language);
    await settled(page, 'arcade');
    await page.waitForFunction(() => window.__debug.feed()?.lastBlock === 256 && !window.__debug.feed().inFlight);
    await page.getByRole('button', { name: /链上节拍|Chain Beat/ }).click();
    return page.getByRole('button', { name: /开始游戏 →|Play now →/ });
  }

  async function start(page) {
    await dialog(page).getByRole('button', { name: /^(开始|Start)$/ }).click();
    await dialog(page).getByRole('button', { name: /^(跳过|Skip)$/ }).click();
    await waitPhase(page, 'countdown');
  }

  const warm = fixture(132);
  await test('节拍：开局零请求', async (page, chunks) => {
    const play = await cabinet(page);
    assert.deepEqual(await debug(page), { open: false });
    assert.ok(![...chunks].some(path => /\/assets\/beat-/.test(path)));
    await play.click();
    await dialog(page).getByRole('button', { name: '开始', exact: true }).click();
    // 等到新一轮城市轮询结束，让开局计数窗口远离下一次后台轮询。
    await page.waitForResponse(response => new URL(response.url()).origin === new URL(NETS.mainnet.rpc).origin
      && response.request().method() === 'POST' && response.request().postDataJSON()?.method === 'eth_blockNumber');
    await page.waitForFunction(() => {
      const feed = window.__debug.feed();
      return feed.totalRead === 132 && !feed.inFlight;
    });
    const before = warm.calls.length;
    await dialog(page).getByRole('button', { name: '跳过', exact: true }).click();
    await waitPhase(page, 'countdown');
    const state = await debug(page);
    assert.equal(state.source, 'bus');
    assert.equal(state.requests, 0);
    assert.equal(state.bytes, 0);
    assert.equal(state.chartCount, 132);
    assert.equal(warm.calls.length, before);
  }, { respond: warm.respond });

  await test('节拍：命中判定与高档渲染预算', async page => {
    await (await cabinet(page)).click();
    await start(page);
    const { nextNote } = await debug(page);
    await page.waitForFunction(t => window.__debug.minigame().audioTime >= t - .055, nextNote.t,
      { polling: 10 });
    const key = ['d', 'f', 'j', 'k'][nextNote.lane];
    await page.keyboard.down(key);
    const state = await debug(page);
    assert.ok(state.counts.perfect + state.counts.great + state.counts.good >= 1, JSON.stringify(state));
    assert.ok(state.combo >= 1);
    const quality = await page.evaluate(() => window.__debug.place().render.quality);
    budget({ ...state.render, quality }, 'high', 160, 150_000, '节拍高档渲染预算');
    assert.ok(state.render.calls > 0);
    await page.keyboard.up(key);
  }, fixtureOptions(132));

  await test('节拍：Esc 退出释放', async page => {
    const play = await cabinet(page);
    await play.click();
    await start(page);
    await waitPhase(page, 'playing');
    const frame = await page.evaluate(() => window.__debug.venue('arcade').screenFrame);
    await page.keyboard.press('Escape');
    await waitPhase(page, 'paused');
    await page.waitForFunction(() => window.__debug.minigame().audio.state === 'suspended');
    assert.equal(await page.evaluate(() => window.__debug.venue('arcade').screenFrame), frame);
    await page.keyboard.press('Escape');
    await waitPhase(page, 'playing');
    await page.keyboard.press('Escape');
    await dialog(page).getByRole('button', { name: '回到游戏厅', exact: true }).click();
    await dialog(page).waitFor({ state: 'detached' });
    await page.waitForFunction(() => window.__debug.minigame().audio.state === 'closed');
    const state = await debug(page);
    assert.equal(state.open, false);
    assert.equal(state.audio.liveNodes, 0);
    assert.deepEqual(state.render, { released: true, calls: 0, triangles: 0, geometries: 0, textures: 0 });
    await settled(page, 'arcade');
    await page.waitForFunction(frame => window.__debug.venue('arcade').screenFrame > frame, frame);
    assert.equal(await play.evaluate(button => button === document.activeElement), true);
  }, fixtureOptions(132));

  const sparse = fixture(4, true);
  await test('节拍：回填预算与隐私', async page => {
    await (await cabinet(page)).click();
    await start(page);
    const state = await debug(page);
    assert.equal(state.source, 'bus+backfill');
    assert.ok(state.requests > 0 && state.requests <= 2);
    assert.ok(state.bytes > 0 && state.bytes <= 60_000);
    for (const { params } of sparse.calls) {
      assert.ok(!JSON.stringify(params).toLowerCase().includes(USDC_NATIVE_LOG.toLowerCase()));
    }
    assert.doesNotMatch(await dialog(page).innerText(), /0x[0-9a-f]{6,}/i);
    await finish(page);
    const copy = await dialog(page).innerText();
    assert.match(copy, /4 笔真实转账/);
    assert.match(copy, /少于 120 笔/);
    assert.doesNotMatch(copy, /0x[0-9a-f]{6,}|250[,.]?000/i);
    log('节拍回填开销', { requests: state.requests, bytes: state.bytes });
  }, { respond: sparse.respond });

  if (process.env.BEAT_SHOTS === '1') for (const language of ['zh', 'en']) {
    await test('节拍：截图 ' + language, async page => {
      const play = await cabinet(page, language);
      await page.waitForFunction(() => window.__debug.venue('arcade').framed === 'chain-beat');
      await shot(page, language + '-cabinet');
      await play.click();
      await start(page);
      await shot(page, language + '-countdown');
      // 首音符由模拟数据里的鲸鱼转账生成，进入谱面时保留其剪影和金色边框。
      await page.waitForFunction(() => window.__debug.minigame().audioTime >= 1.5);
      await shot(page, language + '-whale');
      await finish(page);
      await shot(page, language + '-result');
    }, fixtureOptions(132));
  }
}

function fixtureOptions(count) {
  return { respond: fixture(count).respond };
}

async function finish(page) {
  // 仅离线测试注入的事件，用于验证结算，无需等待整局音频。
  await page.evaluate(() => window.dispatchEvent(new Event('beat:e2e-finish')));
  await waitPhase(page, 'result');
}
