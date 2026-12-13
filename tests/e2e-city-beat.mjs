import assert from 'node:assert/strict';
import { GRID, LEAD_IN } from '../src/minigames/beat/chart.js';
import { BAR } from '../src/minigames/beat/song.js';
import { TRANSFER_TOPIC, USDC } from '../src/config.js';

const CITY_FIRST_BLOCK = 246;
const CITY_HEAD = 256;
const debug = page => page.evaluate(() => window.__debug.minigame());
const waitPhase = (page, phase) => page.waitForFunction(phase => window.__debug.minigame()?.phase === phase, phase);
const dialog = page => page.locator('dialog.minigame');

function transfers(count, screenshot) {
  const hex = n => '0x' + n.toString(16);
  const word = n => '0x' + n.toString(16).padStart(64, '0');
  const now = Math.floor(Date.now() / 1000);
  // 区块内多笔扎堆，真实到达时间中间保留一段 9 秒空档。
  const arrivals = [0, 1, 1, 3, 4, 13, 14, 16, 16, 17, 19];
  const block = i => Math.floor(i * arrivals.length / count);
  const time = i => now - arrivals.at(-1) + arrivals[block(i)];
  const amounts = [78, .5, 158, 81];
  function amount(i) {
    if (i === 0 || (screenshot && i === count - 72)) return 250_000;
    if (i === 28 || i === 72 || i === 108) return 25_000;
    if (!screenshot) return 1 + i % 80;
    return i === count - 1 ? 9_999 : amounts[i % amounts.length];
  }
  return Array.from({ length: count }, (_, i) => ({
    address: USDC, topics: [TRANSFER_TOPIC, word(1), word(2)],
    transactionHash: word(i + 100), logIndex: hex(i), blockNumber: hex(CITY_FIRST_BLOCK + block(i)),
    blockTimestamp: hex(time(i)),
    data: word(amount(i) * 1_000_000),
  }));
}

function fixture(count, { refill = false, screenshot = false } = {}) {
  const logs = transfers(count, screenshot);
  if (refill) {
    // 模拟两笔来自总线、两笔来自历史，同一时间戳循环填满整章。
    logs[0].blockNumber = '0xf4';
    logs[1].blockNumber = '0xf5';
    for (const log of logs) log.blockTimestamp = logs[0].blockTimestamp;
  }
  const calls = [];
  return {
    calls,
    respond(method, params) {
      if (method === 'eth_getLogs' || method === 'eth_blockNumber') calls.push({ method, params });
      if (method !== 'eth_getLogs') return;
      const [filter] = params;
      if (![filter.address].flat().includes(USDC) || ![filter.topics?.[0]].flat().includes(TRANSFER_TOPIC)) return;
      return logs.filter(log => Number(log.blockNumber) >= Number(filter.fromBlock)
        && Number(log.blockNumber) <= Number(filter.toBlock));
    },
  };
}

export async function testBeat({ test, open, settled, budget, log, blockArcadeGamePopups, shot }) {
  async function cabinet(page, language = 'zh') {
    await blockArcadeGamePopups(page);
    await open(page, '?place=arcade&capture&lang=' + language);
    await settled(page, 'arcade');
    await page.waitForFunction(head => window.__debug.feed()?.lastBlock === head && !window.__debug.feed().inFlight, CITY_HEAD);
    await page.getByRole('button', { name: /链上节拍|Chain Beat/ }).click();
    return page.getByRole('button', { name: /^(开始玩 →|Start playing →)$/ });
  }

  async function start(page, checkSpace = false) {
    await dialog(page).getByRole('button', { name: /^(开始|Start)$/ }).click();
    const skip = dialog(page).getByRole('button', { name: /^(跳过|Skip)$/ });
    if (checkSpace) {
      await skip.focus();
      await page.keyboard.press('Space');
      assert.equal((await debug(page)).phase, 'calibration');
    }
    await skip.click();
    await waitPhase(page, 'countdown');
  }

  const warm = fixture(132);
  await test('节拍：开局零请求', async (page, chunks) => {
    const play = await cabinet(page);
    assert.deepEqual(await debug(page), { open: false, id: null });
    assert.ok(![...chunks].some(path => /\/assets\/beat-/.test(path)));
    await play.click();
    await page.waitForFunction(() => {
      const feed = window.__debug.feed();
      return feed.totalRead === 132 && !feed.inFlight;
    });
    // 总线就绪时游戏可能仍在载入，开局文案也会每秒刷新。
    await dialog(page).getByText(/^已收到 132 笔链上转账 · 够了，可以开始$/).waitFor();
    const before = warm.calls.length;
    await start(page, true);
    const state = await debug(page);
    const stage = dialog(page).locator('.beat-stage');
    assert.equal(await stage.evaluate(element => element === document.activeElement), true);
    // 主动把焦点移到顶栏退出按钮，覆盖玩家 Tab 导航后的情况。
    const back = dialog(page).locator('header button').first();
    await back.evaluate(button => {
      window.__beatButtonClicks = 0;
      button.addEventListener('click', () => window.__beatButtonClicks++, { once: true });
      button.focus();
    });
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(() => window.__beatButtonClicks), 0);
    assert.ok(['countdown', 'playing'].includes((await debug(page)).phase));
    assert.equal(state.source, 'bus');
    assert.equal(state.requests, 0);
    assert.equal(state.bytes, 0);
    assert.equal(state.pages, 0);
    assert.equal(state.overflow, false);
    assert.ok(state.chartCount > 0 && state.chartCount <= 132);
    assert.equal(state.lanes, 5);
    assert.equal(state.bars, 26);
    assert.equal(state.chapter, 1);
    assert.equal(state.length, LEAD_IN + state.bars * BAR);
    await waitPhase(page, 'playing');
    assert.equal((await debug(page)).section, 'intro');
    // 城市首轮从 246 起读，覆盖范围之前的日志查询来自回填。
    assert.ok(!warm.calls.slice(before).some(({ method, params }) => method === 'eth_getLogs'
      && Number(params[0].fromBlock) >= 0 && Number(params[0].fromBlock) < CITY_FIRST_BLOCK));
    const beforeChapter = await debug(page);
    await page.evaluate(() => window.dispatchEvent(new Event('beat:e2e-finish')));
    await page.waitForFunction(() => window.__debug.minigame().chapter === 2);
    const chapter = await debug(page);
    assert.equal(chapter.phase, 'playing');
    assert.equal(chapter.chaptersCleared, 1);
    assert.equal(chapter.chapterStart, LEAD_IN + 26 * BAR);
    assert.equal(chapter.chapterLength, 24 * BAR);
    assert.equal(chapter.requests, beforeChapter.requests);
    assert.equal(chapter.audio.silences, beforeChapter.audio.silences);
    assert.ok(chapter.audio.scheduledSteps > beforeChapter.audio.scheduledSteps);
    assert.ok(chapter.audio.lastScheduledTime >= chapter.chapterStart);
    assert.ok(chapter.audio.liveNodes > 3);
    await dialog(page).getByText(/^第 1 章完成 · 本章 [\d,]+ 分 · 准确率 \d+%$/).waitFor();
    assert.equal(await dialog(page).locator('.beat-chapter').innerText(), '第 2 章');
    assert.ok(!warm.calls.slice(before).some(({ method, params }) => method === 'eth_getLogs'
      && Number(params[0].fromBlock) < CITY_FIRST_BLOCK));
    await finish(page);
    const resultText = await dialog(page).innerText();
    assert.match(resultText, /已完成 1 章/);
    assert.match(resultText, /第 2 章进行到 \d+%/);
    assert.match(resultText, /总分\s+\d/);
    assert.doesNotMatch(resultText, /0x[0-9a-f]{6,}/i);
    await dialog(page).getByRole('button', { name: '再来一局', exact: true }).click();
    await waitPhase(page, 'countdown');
    const replay = await debug(page);
    assert.deepEqual([replay.chapter, replay.chaptersCleared, replay.score, replay.combo], [1, 0, 0, 0]);
  }, { respond: warm.respond });

  await test('节拍：命中判定与高档渲染预算', async page => {
    await (await cabinet(page)).click();
    await start(page);
    const { nextNote } = await debug(page);
    assert.equal(nextNote.lane, 2);
    assert.ok(nextNote.hold > 0);
    await page.waitForFunction(t => window.__debug.minigame().audioTime >= t - .055, nextNote.t,
      { polling: 10 });
    const laneKey = ['d', 'f', ' ', 'j', 'k'][nextNote.lane];
    const key = laneKey === ' ' ? 'Space' : laneKey;
    await page.keyboard.down(key);
    const state = await debug(page);
    assert.ok(state.counts.perfect + state.counts.great + state.counts.good >= 1, JSON.stringify(state));
    assert.ok(state.combo >= 1);
    const quality = await page.evaluate(() => window.__debug.place().render.quality);
    budget({ ...state.render, quality }, 'high', 160, 140_000, '节拍高档渲染预算');
    assert.ok(state.render.triangles >= 60_000);
    await page.waitForFunction(() => window.__debug.minigame().ticks > 0);
    await page.waitForFunction(perfect => window.__debug.minigame().counts.perfect === perfect + 1, state.counts.perfect);
    await page.keyboard.up(key);
    const holdTicks = dialog(page).locator('.beat-hold-tick');
    await page.waitForFunction(() => [...document.querySelectorAll('.beat-hold-tick')].every(tick => tick.hidden));
    assert.equal(await holdTicks.count(), 5);
    await finish(page);
    assert.doesNotMatch(await dialog(page).innerText(), /×\s*\d/);
    // 普通首章 86 格，转账少一笔时从最早的鲸鱼转账开始循环复用。
  }, fixtureOptions(85));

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
    await page.keyboard.press('Space');
    await waitPhase(page, 'playing');
    await page.keyboard.press('Escape');
    await dialog(page).getByRole('button', { name: '退出', exact: true }).click();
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

  const sparse = fixture(4, { refill: true });
  await test('节拍：回填预算与隐私', async page => {
    await (await cabinet(page)).click();
    // 同时间戳的样本使用默认速率估算。
    await dialog(page).getByText(/^已收到 2 笔链上转账 · 攒到 120 笔谱面就不重复（大约还要 40 秒）$/).waitFor();
    await start(page);
    const state = await debug(page);
    assert.equal(state.source, 'bus+backfill');
    assert.equal(state.pages, 2);
    assert.equal(state.overflow, false);
    assert.ok(state.requests > 0 && state.requests <= 2);
    assert.ok(state.bytes > 0 && state.bytes <= 60_000);
    assert.ok(state.chartCount > 4);
    assert.equal(state.reused, true);
    assert.equal(state.bars, 26);
    assert.equal(state.length, LEAD_IN + 26 * BAR);
    const historicalReads = sparse.calls.filter(({ method, params }) => method === 'eth_getLogs'
      && Number(params[0].fromBlock) < CITY_FIRST_BLOCK);
    assert.equal(historicalReads.length, state.requests);
    assert.equal(Number(historicalReads[0].params[0].toBlock), CITY_FIRST_BLOCK - 1);
    for (const { params: [filter] } of historicalReads) {
      assert.ok(Number(filter.fromBlock) <= Number(filter.toBlock));
      assert.ok(Number(filter.toBlock) < CITY_FIRST_BLOCK);
    }
    for (const { params } of sparse.calls) {
      assert.ok(!JSON.stringify(params).toLowerCase().includes('ffffffff'));
    }
    assert.doesNotMatch(await dialog(page).innerText(), /0x[0-9a-f]{6,}/i);
    await page.evaluate(() => window.dispatchEvent(new Event('beat:e2e-finish')));
    await page.waitForFunction(() => window.__debug.minigame().chaptersCleared === 1);
    assert.equal((await debug(page)).requests, state.requests);
    await finish(page);
    assert.ok((await debug(page)).counts.miss >= 4);
    const copy = await dialog(page).innerText();
    assert.match(copy, /4 笔真实转账/);
    assert.match(copy, /部分转账重复使用/);
    assert.match(await dialog(page).locator('.beat-data-range').innerText(), /^\d{2}:\d{2}–\d{2}:\d{2}$/);
    assert.doesNotMatch(copy, /0x[0-9a-f]{6,}|250[,.]?000/i);
    log('节拍回填开销', { requests: state.requests, bytes: state.bytes });
  }, { respond: sparse.respond });

  if (process.env.BEAT_SHOTS === '1') for (const language of ['zh', 'en']) {
    await test('节拍：截图 ' + language, async page => {
      const play = await cabinet(page, language);
      await page.waitForFunction(() => window.__debug.venue('arcade').framed === 'chain-beat');
      await shot(page, language + '-cabinet');
      await play.click();
      const easy = dialog(page).getByRole('radio', { name: language === 'zh' ? '简单' : 'Easy', exact: true });
      await easy.check();
      assert.equal(await easy.isChecked(), true);
      await start(page);
      const { length } = await debug(page);
      const openingEnd = Math.min(length, LEAD_IN + 21 * BAR);
      await playOpening(page, openingEnd);
      await shot(page, language + '-countdown');
      // 首音符由模拟数据里的鲸鱼转账生成，进入谱面时保留其剪影和金色边框。
      await page.waitForFunction(() => window.__debug.minigame().audioTime >= 1.5);
      await shot(page, language + '-whale');
      await page.waitForFunction(() => window.__beatShotHits >= 8
        && window.__debug.minigame().combo > 0 && !document.querySelector('.beat-rating').hidden);
      await shot(page, language + '-playing');
      await page.waitForFunction(() => {
        const { phase, section, combo } = window.__debug.minigame();
        return phase === 'playing' && section === 'drop' && combo > 0;
      }, undefined, { timeout: 55_000 });
      await shot(page, language + '-drop');
      const played = await debug(page);
      assert.ok(played.counts.perfect + played.counts.great + played.counts.good >= 16
        && played.score > 0, JSON.stringify(played));
      await finish(page);
      const range = dialog(page).locator('.beat-data-range');
      assert.match(await range.innerText(), /^\d{2}:\d{2}–\d{2}:\d{2}$/);
      assert.equal(await range.evaluate(span => getComputedStyle(span).whiteSpace), 'nowrap');
      await shot(page, language + '-result');
    }, { respond: fixture(132, { screenshot: true }).respond });
  }
}

function fixtureOptions(count) {
  return { respond: fixture(count).respond };
}

async function finish(page) {
  await page.keyboard.press('Escape');
  await waitPhase(page, 'paused');
  await dialog(page).getByRole('button', { name: /^(结算|Finish)$/ }).click();
  await waitPhase(page, 'result');
}

// 在页面内按音频时钟派发 DOM 按键，使用与玩家一致的长按与计分路径。
function playOpening(page, openingEnd) {
  return page.evaluate(({ grid, end }) => {
    const input = document.querySelector('.beat-stage');
    const keys = ['d', 'f', ' ', 'j', 'k'];
    const held = new Map();
    window.__beatShotHits = 0;
    function key(type, lane) {
      input.dispatchEvent(new KeyboardEvent(type, { key: keys[lane], bubbles: true, cancelable: true }));
    }
    function frame() {
      const { audioTime, nextNote, phase } = window.__debug.minigame();
      if (phase !== 'playing' && phase !== 'countdown') return;
      for (const [lane, until] of held) {
        if (audioTime < until) continue;
        key('keyup', lane);
        held.delete(lane);
      }
      let note = nextNote;
      while (note && note.t < end && !held.has(note.lane)) {
        const step = Math.round(note.t / grid);
        const offset = step % 11 === 0 ? .107 : step % 5 === 0 ? .068 : .025;
        if (audioTime < note.t - offset) break;
        key('keydown', note.lane);
        const following = window.__debug.minigame().nextNote;
        if (following?.t === note.t && following?.lane === note.lane) {
          key('keyup', note.lane);
          break;
        }
        if (note.hold) held.set(note.lane, note.t + note.hold);
        else key('keyup', note.lane);
        window.__beatShotHits++;
        note = following;
      }
      if (note?.t < end || held.size) setTimeout(frame, 8);
    }
    requestAnimationFrame(frame);
  }, { grid: GRID, end: openingEnd });
}
