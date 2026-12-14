import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { barSeconds, ffmpeg, height, output, parseFlags, readJson, segments, takeId, takeName, width } from './common.mjs';
import { createAvRecorder, createCdpRecorder } from './recorders.mjs';
import { eventSignal, lookupContract, projectedEventPoint, shots as coreShots, venues } from './shots.js';
import { extraShots } from './extra-shots.js';

import { activityOrder, discoverContracts, production } from './live-data.mjs';
import { bootFinished, frameSettleMs, requireCleanTake } from './boot-check.mjs';

const local = 'http://127.0.0.1:8960';
const shots = { ...coreShots, ...extraShots };
const [requested, ...args] = process.argv.slice(2);
const options = parseFlags(args, ['base', 'seconds', 'take', 'method', 'crop', 'variant']);
let ids = requested === 'S6' ? venues.map(venue => 'S6:' + venue) : requested === 'Q'
  ? segments.map(segment => segment.id).filter(id => id.startsWith('Q:')) : requested?.split(',') ?? [];
const take = options.take ?? '1';
const trial = /(?:^|-)trial(?:-|$)/.test(take);
const method = options.method ?? 'cdp';
const alternate = options.variant === 'alternate';
const base = new URL(options.base ?? local);
if (!ids.length || ids.some(id => !Object.hasOwn(shots, id)) || !takeId(take) ||
    options.variant && !alternate ||
    !['cdp', 'avfoundation'].includes(method) || !['http:', 'https:'].includes(base.protocol)) {
  throw new Error('用法：director.mjs <段落或逗号分隔的段落列表> [--base URL] [--seconds N] [--take K] [--variant alternate] [--method cdp|avfoundation] [--crop 宽:高:左:顶]');
}
const dir = join(output, 'takes');
mkdirSync(dir, { recursive: true });
const secondsOf = id => Number(options.seconds ?? shots[id].seconds ?? segments.find(segment => segment.id === id)?.duration);
for (const id of ids) {
  const seconds = secondsOf(id);
  if (!Number.isFinite(seconds) || seconds <= (shots[id].entry ? 2 * barSeconds + 1 : 0) || seconds > (trial ? 20 : 180)) throw new Error('录制秒数超出范围');
  const name = takeName(id, take);
  if (existsSync(join(dir, name + '.mov')) || existsSync(join(dir, name + '.json'))) {
    throw new Error('已存在同名试录或元数据：' + name);
  }
}

const argsForBrowser = ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--no-proxy-server',
  '--autoplay-policy=no-user-gesture-required', '--js-flags=--max-old-space-size=1024'];
if (process.platform === 'darwin') argsForBrowser.push('--use-angle=metal');
if (method === 'avfoundation') argsForBrowser.push('--window-position=0,0');
const browser = await chromium.launch({
  headless: method === 'cdp', channel: 'chromium', args: argsForBrowser, timeout: 18_000,
});
const fmt = seconds => Number(seconds.toFixed(3));
let failed = false;

function isReadOnly(request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return true;
  if (request.method() !== 'POST') return false;
  try {
    const payload = request.postDataJSON();
    const calls = Array.isArray(payload) ? payload : [payload];
    return calls.length > 0 && calls.every(call =>
      /^(?:eth_get[A-Za-z]+|eth_(?:call|chainId|blockNumber|feeHistory|gasPrice|maxPriorityFeePerGas|estimateGas)|net_version)$/.test(call?.method));
  } catch { return false; }
}

const curveFile = join(output, 'v2-rewind-rpc-curve.json');
const rankingFile = join(output, 's8-contracts.json');
const usableCurve = curve => curve?.scope === 'curve' && !curve.warming &&
  curve.minutes?.length === 60 && Date.now() - curve.toMs < 300_000;
let activity;
const url = new URL(base);
for (const [key, value] of Object.entries({ capture: '1', lang: 'en', place: 'map', net: 'mainnet' })) {
  url.searchParams.set(key, value);
}

async function configureContext(context, info) {
  await context.route('**/*', async route => {
    const request = route.request();
    if (!isReadOnly(request)) {
      info.blockedWrites++;
      return route.abort('blockedbyclient');
    }
    const target = new URL(request.url());
    const rewindCurve = target.pathname === '/api/recent' && target.searchParams.has('curve');
    if (target.origin !== base.origin || !target.pathname.startsWith('/api/') ||
        base.origin === production && !rewindCurve) return route.continue();
    function recordedCurve(source) {
      if (!rewindCurve || !existsSync(curveFile)) return null;
      const curve = readJson(curveFile);
      if (!usableCurve(curve)) return null;
      info.replaySource = source;
      return route.fulfill({ json: { ...curve, promoSource: 'usdc-rpc' } });
    }
    if (shots[info.id]?.rewind && !trial) {
      const exact = recordedCurve('公开主网 RPC 完整一小时原生 USDC 转账扫描');
      if (exact) return exact;
    }
    const fallback = () => recordedCurve('线上曲线不可用，使用公开 RPC 的一小时最大真实 USDC 转账');
    try {
      const upstream = await route.fetch({ url: new URL(target.pathname + target.search, production).href,
        headers: { accept: 'application/json' }, timeout: 12_000, maxRedirects: 0 });
      if (rewindCurve && (!upstream.ok() || !usableCurve(await upstream.json().catch(() => null)))) {
        const replacement = fallback();
        if (replacement) return replacement;
      }
      return route.fulfill({ response: upstream });
    } catch { return fallback() || route.continue(); }
  });
  await context.routeWebSocket('**/*', route => route.close());
  if (shots[info.id]?.debugPose) await context.addInitScript(() => { window.__cityE2E = {}; });
  await context.addInitScript(() => {
    const hideLanguage = () => {
      const style = document.createElement('style');
      style.textContent = '#langBtn { display:none !important; }';
      document.head.append(style);
    };
    if (document.head) hideLanguage();
    else document.addEventListener('DOMContentLoaded', hideLanguage, { once: true });
    try {
      for (const key of ['arc-city-hints', 'arc-venue-hints', 'arc-city-guide-seen', 'arc-city-ambient-seen', 'arc-venue-ambient-hint']) {
        localStorage.setItem(key, 'seen');
      }
    } catch { /* 空白页没有可用存储。 */ }
  });
}

async function prepareRewind() {
  if (existsSync(curveFile)) {
    const cached = readJson(curveFile);
    if (usableCurve(cached) && Date.now() - cached.toMs < (trial ? 300_000 : 100_000)) return;
  }
  if (trial) {
    try {
      const recent = await fetch(production + '/api/recent?curve=', { signal: AbortSignal.timeout(9000) });
      const snapshot = recent.ok && await recent.json();
      if (usableCurve(snapshot)) return;
    } catch { /* 官方曲线不可用时直接读取主网。 */ }
  }
  const { curve } = await discoverContracts({ includeContracts: false });
  if (curve) writeFileSync(curveFile, JSON.stringify(curve, null, 2) + '\n');
}

async function verifyLookup(page, info) {
  const ranked = existsSync(rankingFile) ? readJson(rankingFile) : null;
  const checked = ranked?.contracts.find(candidate => candidate.address === lookupContract);
  const footprints = page.locator('#lookup [data-footprint-place]:visible');
  const close = page.locator('#lookup .lookup-close');
  await page.locator('#lookupBtn').click();
  const input = page.locator('#lookup .lookup-form input');
  await input.fill(lookupContract);
  await input.press('Enter');
  await footprints.first().waitFor({ timeout: 20_000 });
  info.lookupContract = { ...checked, address: lookupContract,
    footprint: await footprints.evaluateAll(items => items.map(el => el.dataset.footprintPlace)) };
  await close.click();
  await page.locator('#lookup').waitFor({ state: 'hidden' });
}

async function record(id) {
  const shot = shots[id];
  const shotUrl = new URL(url);
  const params = alternate ? { ...shot.params, ...shot.altParams } : shot.params ?? {};
  for (const [key, value] of Object.entries(params)) shotUrl.searchParams.set(key, value);
  if (shot.focus) shotUrl.searchParams.set('focus', shot.focus);
  else shotUrl.searchParams.delete('focus');
  const seconds = secondsOf(id);
  const name = takeName(id, take);
  const info = { id, take, lang: 'en', method, url: shotUrl.href, seconds, startedAt: new Date().toISOString(),
    ...(activity && { activity }), actions: [], events: [], liveEventCaptured: false, blockedWrites: 0, errors: [] };
  let venueWaitStarted;
  const work = mkdtempSync(join(dir, '.frames-'));
  const setupStart = performance.now();
  const context = await browser.newContext({ viewport: method === 'cdp' ? { width, height } : null,
    deviceScaleFactor: method === 'cdp' ? 1 : undefined, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
  let page = await context.newPage();
  page.on('pageerror', error => info.errors.push(String(error)));
  page.setDefaultTimeout(3000);
  await configureContext(context, info);
  const held = new Map();
  const releases = [];
  let clock;
  let stageSeconds = seconds, stageOffset = 0, phase = 'take';
  const elapsed = () => clock === undefined ? undefined : fmt(stageOffset + (performance.now() - clock) / 1000);
  const remaining = () => clock === undefined ? Infinity : Math.max(1, stageSeconds * 1000 - (performance.now() - clock));

  async function action(step) {
    const { at, ...detail } = step;
    if (at !== undefined) await delay(Math.max(0, at * 1000 - (performance.now() - clock)));
    if (clock !== undefined && (at >= stageSeconds || remaining() <= 1)) return;
    const entry = { ...detail, plannedAt: at === undefined ? undefined : at + stageOffset, at: elapsed(), phase: clock === undefined ? 'setup' : phase };
    if (clock === undefined) entry.setupAt = fmt((performance.now() - setupStart) / 1000);
    info.actions.push(entry);
    const timeout = Math.min((step.timeout ?? 3) * 1000, remaining());
    const options = { timeout };
    const locate = selector => {
      const target = page.locator(selector);
      return step.occurrence === 'last' ? target.last() : target.first();
    };
    try {
      if (step.key) {
        if (!step.hold) await page.keyboard.press(step.key);
        else {
          const token = Symbol();
          await page.keyboard.down(step.key);
          held.set(step.key, token);
          const release = async () => {
            if (held.get(step.key) !== token) return;
            held.delete(step.key);
            await page.keyboard.up(step.key);
          };
          if (clock === undefined) {
            await delay(step.hold * 1000);
            await release();
          } else {
            const controller = new AbortController();
            releases.push({ controller, done: delay(Math.min(step.hold * 1000, remaining()), undefined,
              { signal: controller.signal }).then(release, () => {}).catch(error => info.errors.push(String(error))) });
          }
        }
      } else if (step.pose) {
        entry.position = await page.evaluate(({ venue, ...config }) => {
          const debug = window.__debug;
          return debug.roamChaseMove?.(venue, config) ? debug.promoRoam?.().point : null;
        }, step.pose);
        if (!entry.position) throw new Error('无法预定位漫游载具');
      } else if (step.camera) {
        const applied = await page.evaluate(preset => window.__debug?.promoCamera?.(preset), step.camera);
        if (!applied) throw new Error('电影镜头未启用：' + step.camera);
      } else if (step.queryCSS) {
        await page.addStyleTag({ content: step.queryCSS });
      } else if (step.inspect) {
        entry.evidence = await locate(step.selector).evaluate(element => ({ text: element.textContent.trim().slice(0, 300),
          data: { ...element.dataset }, alt: element.getAttribute('alt'), title: element.getAttribute('title') }), undefined, options);
      } else if (step.worldProbe) {
        entry.evidence = await page.evaluate(() => ({ weather: document.querySelector('.city-weather-chip')?.dataset.weather,
          night: document.querySelector('.city-night-mode')?.getAttribute('aria-pressed'),
          scene: window.__debug?.place?.(), camera: window.__debug?.promoRoam?.() }));
      } else if (step.paste) {
        const value = step.paste === true ? lookupContract : step.paste;
        const input = step.pasteTo && locate(step.pasteTo);
        if (input) await input.focus(options);
        await page.evaluate(text => navigator.clipboard.writeText(text), value);
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+v' : 'Control+v');
        if (input && await input.inputValue(options) !== value) {
          await page.keyboard.press(process.platform === 'darwin' ? 'Control+v' : 'Meta+v');
          if (await input.inputValue(options) !== value) throw new Error('剪贴板地址未进入搜索框');
        }
      } else if (step.ringStart) {
        entry.pose = await page.evaluate(({ point, heading }) => {
          const debug = window.__debug;
          if (!debug.roamChaseMove('stadium', { heading, offset: [0, 0] })) return null;
          const { point: parked } = (debug.promoRoam ?? debug.roam)();
          if (!debug.roamChaseMove('stadium', { heading, offset: point.map((value, axis) => value - parked[axis]) })) return null;
          return (debug.promoRoam ?? debug.roam)().point;
        }, step.ringStart);
        if (!entry.pose) throw new Error('无法预定位体育场环道');
      } else if (step.driveSample) {
        entry.pose = await page.evaluate(() => {
          const { point, speed, heading, warping, flight, roll, cameraPreset } = window.__debug.promoRoam();
          return { point, speed, heading, warping, flight, roll, cameraPreset };
        });
        if (step.expectRoll && !entry.pose?.roll) throw new Error('此时没有检测到真实翻滚');
      } else if (step.arcade) {
        const point = await page.evaluate(({ id, part }) => window.__debug?.arcadePoint?.(id, part), step.arcade);
        if (!Array.isArray(point)) throw new Error('未检测到可交互游戏柜');
        await page.mouse.click(...point);
      } else if (step.lookupLink) {
        const link = locate(step.lookupLink);
        entry.address = await link.getAttribute('data-lookup', options);
        await link.click(options);
      } else if (step.lookupFootprints) {
        const links = page.locator('#lookup [data-footprint-place]:visible');
        await links.first().waitFor(options);
        entry.footprint = await links.evaluateAll(items => items.map(el => el.dataset.footprintPlace));
      } else if (step.click) await locate(step.click).click(options);
      else if (step.hover) await locate(step.hover).hover(options);
      else if (step.fill) await locate(step.fill).fill(step.value ?? info.lookupContract.address, options);
      else if (Number.isFinite(step.wheel)) {
        const [x, y] = step.atPoint ?? [.5, .5];
        const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
        await page.mouse.move(x * size.width, y * size.height);
        await page.mouse.wheel(0, step.wheel);
      } else if (step.drag) {
        const { selector, from, to, seconds: travel, button = 'left' } = step.drag;
        const box = await locate(selector).boundingBox(options);
        if (!box) throw new Error('拖动目标不可见');
        await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
        await page.mouse.down({ button });
        try {
          const count = Math.max(2, Math.round(travel * 20));
          const start = performance.now();
          for (let i = 1; i <= count && remaining() > 1; i++) {
            await delay(Math.max(0, Math.min(remaining(), travel * 1000 * i / count - (performance.now() - start))));
            const x = from[0] + (to[0] - from[0]) * i / count;
            const y = from[1] + (to[1] - from[1]) * i / count;
            await page.mouse.move(box.x + box.width * x, box.y + box.height * y);
          }
        } finally { await page.mouse.up({ button }); }
      } else if (step.media) {
        const video = locate(step.media);
        await video.waitFor(options);
        await video.evaluate(el => { el.muted = true; }, undefined, options);
        const play = page.locator('.cinema-play:visible, .cinema-screen-play:visible').first();
        if (await play.isVisible()) await play.click(options);
      } else if (step.pickEvent) {
        const stadium = step.pickEvent === 'stadium';
        const details = page.locator(stadium ? '#card:visible' : '.venue-drawer .venue-detail:visible').first();
        const point = await page.evaluate(projectedEventPoint, step.pickEvent);
        if (point) {
          await page.mouse.click(point.x, point.y);
          try {
            await details.waitFor({ timeout: Math.min(timeout, 1100) });
            if (!/^0x[\da-f]{64}$/i.test(point.hash ?? '')) throw new Error('光圈缺少交易引用');
            await details.and(page.locator(`:is([data-promo-event*="${point.hash}"], :has(a[href*="${point.hash}"]))`))
              .waitFor({ timeout: Math.min(timeout, remaining(), 1100) });
            entry.target = '投影光圈';
            entry.point = point;
          } catch { entry.fallback = '投影位置未打开预期交易详情'; }
        } else entry.fallback = '没有可点击的投影光圈';
        if (!entry.target) {
          const hasLive = info.events.some(event => event.venue === step.pickEvent);
          entry.fallback += hasLive ? '，显示场所列表' : '，实况等待超时后显示场所列表';
          const list = stadium ? '#rows .row:visible' : '.venue-feed-row:visible, .venue-feed-list button:visible';
          const rows = page.locator(list);
          const registration = rows.filter({ hasText: /Registration|登记/i }).first();
          const row = step.pickEvent === 'agents' && await registration.isVisible() ? registration : rows.first();
          if (await row.isVisible()) {
            await row.click({ timeout: Math.min(timeout, remaining()) });
            await details.waitFor({ timeout: Math.min(timeout, remaining()) });
            entry.target = '列表交易详情';
          } else {
            await page.locator('.venue-drawer:visible, #feed:visible').first().waitFor({ timeout: Math.min(timeout, remaining()) });
            entry.target = '场所列表或空态';
          }
        }
        if (entry.target !== '场所列表或空态') {
          const marker = entry.target === '投影光圈' ? point?.event : undefined;
          const display = await details.getAttribute('data-promo-event').then(value => JSON.parse(value || 'null'));
          const href = await details.locator('a[href*="/tx/"]').first().getAttribute('href', { timeout: 400 }).catch(() => null);
          const hash = display?.hash ?? href?.match(/0x[\da-f]{64}/i)?.[0] ?? marker?.hash;
          const live = hash && await page.evaluate(value => window.__debug?.promoTransaction?.(value), hash);
          const trustedLive = live && Date.parse(live.observedAt) >= venueWaitStarted;
          const currentRegistration = !live && entry.target === '投影光圈' && step.pickEvent === 'agents' &&
            info.events.some(event => event.venue === 'agents' && event.count > event.baseline) &&
            Math.abs(Date.parse(display?.transactionTime ?? marker?.transactionTime) - venueWaitStarted) < 25_000;
          entry.event = { ...(display ?? marker ?? {}), ...(live ?? {}), hash, venue: step.pickEvent,
            live: Boolean(trustedLive || currentRegistration), at: elapsed() };
          entry.event.amount = display?.amount ?? marker?.amount ?? live?.amount ?? null;
          entry.event.symbol = display?.symbol ?? marker?.symbol ?? live?.symbol ?? null;
          entry.event.transactionTime = live?.transactionTime ?? display?.transactionTime ?? marker?.transactionTime ?? null;
          info.events.push(entry.event);
          info.liveEventCaptured ||= entry.event.live;
        }
      } else if (step.jumpLargest) {
        const candidate = await page.evaluate(() => window.__debug?.promoRewindLargest?.());
        if (!candidate) throw new Error('时光机没有可定位的金额记录');
        const marker = page.locator('.city-rewind-major[data-promo-largest]').first();
        if (candidate.marker) {
          try { await marker.click({ timeout: Math.min(timeout, 900) }); }
          catch { await page.evaluate(() => window.__debug.promoRewindLargest(true)); }
        } else await page.evaluate(() => window.__debug.promoRewindLargest(true));
        entry.replayed = { ...candidate, view: candidate.place === 'lighthouse' && candidate.tier === 'major'
          ? '灯塔大额回放' : '最大金额场景回退' };
        info.events.push({ venue: candidate.place, kind: candidate.kind, amount: candidate.amount, live: false, source: '时光机回放',
          transactionTime: new Date(candidate.at).toISOString(), observedAt: new Date().toISOString(), at: elapsed() });
      } else if (step.waitFor === 'event') {
        const since = performance.now();
        venueWaitStarted ??= Date.now();
        let baseline = await page.evaluate(eventSignal, step.venue);
        const stop = since + Math.min(60_000, timeout);
        let observed = false, projected = false;
        while (performance.now() < stop) {
          const point = await page.evaluate(projectedEventPoint, step.venue);
          const active = point?.hash && await page.evaluate(hash => window.__debug?.promoTransaction?.(hash), point.hash);
          if (active && Date.parse(active.observedAt) >= venueWaitStarted) {
            if (!observed) info.events.push({ ...active, venue: step.venue, waitedSeconds: fmt((performance.now() - since) / 1000),
              at: stageOffset, source: '实况光圈预检' });
            projected = true;
            break;
          }
          if (!observed) {
            const current = await page.evaluate(eventSignal, step.venue);
            if (current && baseline && current.count > baseline.count &&
                (current.block === undefined || current.block > baseline.block)) {
              observed = true;
              info.events.push({ venue: step.venue, ...current, baseline: baseline.count, observedAt: new Date().toISOString(),
                waitedSeconds: fmt((performance.now() - since) / 1000), at: stageOffset });
            }
            baseline ??= current;
          }
          if (observed && point) {
            projected = true;
            break;
          }
          await delay(300);
        }
        if (!projected) throw new Error(observed ? '实况已出现，等待可点击光圈超时' : '实况等待超时，录制场所列表或回退详情');
      } else if (step.waitFor === 'scene') {
        await page.waitForFunction(venue => {
          const state = window.__debug?.place?.();
          return state?.current === venue && !state.transition;
        }, step.venue, options);
      } else if (step.waitFor === 'visible' || step.waitFor === 'hidden') {
        await locate(step.selector).waitFor({ state: step.waitFor, ...options });
      } else if (step.waitFor === 'text') {
        await page.waitForFunction(({ selector, pattern }) =>
          new RegExp(pattern).test(document.querySelector(selector)?.textContent ?? ''), step, options);
      } else if (step.waitFor === 'broadcast') {
        await page.locator('.city-broadcast-message:enabled').filter({ hasText: /transfer|转账/i }).waitFor(options);
        info.events.push({ venue: 'map', observedAt: new Date().toISOString(), at: elapsed() });
      } else if (step.waitFor === 'goal' || step.waitFor === 'shot-result') {
        const result = await page.waitForFunction(allowSave => {
          const title = document.querySelector('#banner.on #bBig')?.textContent;
          const kind = title === 'GOAL!' ? 'goal' : allowSave && title === 'SAVED!' ? 'save' : null;
          if (!kind) return false;
          const debug = window.__debug;
          const marker = debug?.promoStadiumPoint?.();
          const event = [...document.querySelectorAll('#rows .row')]
            .find(row => row._ev?.kind === 'shot' && row._ev.goal === (kind === 'goal'))?._ev;
          return { kind, banner: document.querySelector('#bSmall')?.textContent, score: debug?.state?.().score,
            transfer: event ? debug?.promoDescribe?.(event) : marker?.event ?? null };
        }, step.waitFor === 'shot-result', { timeout: Math.min(timeout, 60_000) });
        const found = await result.jsonValue();
        await result.dispose();
        const moment = { ...found, at: elapsed(), observedAt: new Date().toISOString() };
        entry[found.kind] = moment;
        info.events.push({ ...found.transfer, ...moment, eventAt: moment.observedAt, live: true });
        info.liveEventCaptured = true;
      } else if (step.waitFor === 'pitch-ready') {
        await page.waitForFunction(count => window.__debug?.state?.().seen >= count,
          step.transfers ?? 12, { timeout: Math.min(timeout, 30_000) });
      } else if (step.waitFor === 'scoring-shot') {
        await page.waitForFunction(() => window.__debug?.state?.().anim?.kind === 'shot' &&
          document.querySelector('#rows .row')?._ev?.goal === true, undefined, { timeout: Math.min(timeout, 60_000) });
      } else if (step.waitFor === 'mint-press') {
        const press = await page.waitForFunction(() => {
          const info = window.__debug?.venue?.('mint')?.animation;
          if (!(info?.coins > 0)) return false;
          const marker = document.querySelector('.venue-transaction-marker:not([hidden])[data-promo-event]');
          const event = marker && JSON.parse(marker.dataset.promoEvent);
          return { coins: info.coins, transfer: event && window.__debug.promoTransaction?.(event.hash) || event || null };
        }, undefined, { timeout: Math.min(timeout, 60_000) });
        const evidence = await press.jsonValue();
        await press.dispose();
        entry.press = { ...evidence, at: elapsed() };
        info.events.push({ ...evidence.transfer, at: entry.press.at, kind: 'press', venue: 'mint', live: true, coins: evidence.coins });
        info.liveEventCaptured = true;
      } else if (step.waitFor === 'report') {
        await locate('#reportBtn:enabled').waitFor({ timeout: Math.min(timeout, 60_000) });
      } else if (step.waitFor === 'playing') {
        const time = await page.waitForFunction(() => {
          const video = document.querySelector('.cinema-player video, .cinema-screen video');
          return !video?.paused && video?.muted && video.currentTime > .15 && video.currentTime;
        }, undefined, options);
        info.events.push({ venue: 'cinema', mediaTime: await time.jsonValue(), observedAt: new Date().toISOString(), at: elapsed() });
        await time.dispose();
      }
      if (step.recordAs) info.events.push({ venue: step.recordAs, observedAt: new Date().toISOString(), at: elapsed() });
      entry.result = 'ok';
    } catch (error) {
      entry.result = 'missed';
      entry.reason = error.message.split('\n').slice(0, 2).join(' ');
      if (clock === undefined && !step.optional && (step.required || !['event', 'visible'].includes(step.waitFor))) throw error;
    }
    entry.finishedAt = elapsed();
  }

  async function load(waitUntil) {
    const response = await page.goto(shotUrl.href, { waitUntil, timeout: 40_000 });
    if (!response?.ok()) throw new Error('站点 HTTP 状态：' + response?.status());
  }

  let recorder;
  let started = false;
  let failure;
  let focusCheck;
  const recorded = [];
  async function captureStage(label, steps, length, offset, boot = false) {
    const stage = join(work, label);
    mkdirSync(stage);
    stageSeconds = length;
    stageOffset = offset;
    phase = label;
    clock = undefined;
    if (!boot) {
      if (!await page.evaluate(bootFinished)) throw new Error('开录前加载页仍未完成淡出');
      info.recordingStartedAt ??= Date.now();
      requireCleanTake(id, info);
    }
    if (method === 'avfoundation') {
      await page.bringToFront();
      if (!await page.evaluate(() => document.hasFocus())) throw new Error('屏幕录制窗口不在前台');
      recorder = createAvRecorder(stage, options.crop);
      focusCheck = setInterval(() => {
        void page.evaluate(() => document.hasFocus()).then(focused => {
          if (!focused && !failure) {
            failure = new Error('录制窗口失去焦点，已丢弃该素材');
            recorder.cancel();
          }
        }).catch(() => {});
      }, 250);
    } else recorder = await createCdpRecorder(page, stage);
    started = false;
    await recorder.start(length);
    started = true;
    clock = performance.now();
    const loading = boot ? load('commit').catch(error => { failure = error; }) : undefined;
    try {
      for (const step of steps) await action(step);
      await delay(remaining());
    } finally {
      clearInterval(focusCheck);
      await recorder.stop();
      for (const { controller } of releases) controller.abort();
      await Promise.all(releases.map(item => item.done));
      for (const key of held.keys()) await page.keyboard.up(key);
      held.clear();
      releases.length = 0;
      clock = undefined;
    }
    if (loading) await loading;
    if (failure) throw failure;
    recorded.push({ recorder, label, length, end: Date.now() });
  }

  try {
    if (!shot.boot) {
      if (shot.rewind) await prepareRewind();
      await load('domcontentloaded');
      await page.waitForFunction(bootFinished, undefined, { timeout: 45_000 });
      info.bootHiddenAt = Date.now();
      info.captureUi = await page.locator('html[data-promo-capture]').count() > 0;
      if (!info.captureUi) throw new Error('页面未开启宣传录制模式');
      if (shot.verifyContract) {
        await verifyLookup(page, info);
        // 预查响应确认能展示真实足迹，复位页面后从真正空的搜索框开始。
        await load('domcontentloaded');
        await page.waitForFunction(bootFinished, undefined, { timeout: 45_000 });
        info.bootHiddenAt = Date.now();
      }
      const setup = alternate ? shot.altSetup ?? shot.setup : shot.setup;
      for (const step of setup ?? []) await action(step);
      // 页面元素隐藏后，合成器可能仍持有上一张完整画面。
      info.startViewReadyAt = Date.now();
      await delay(frameSettleMs);
      if (alternate && shot.altTrigger) await action(shot.altTrigger);
    }
    if (shot.gameplay) {
      // 游戏柜按真实流程通过同源新标签开局，分别录两段再在节拍点衔接。
      const popup = context.waitForEvent('page', { timeout: 12_000 }).catch(() => null);
      await captureStage('游戏厅', shot.gameplay.actions, shot.gameplay.seconds, 0);
      const game = await popup;
      if (!game) throw new Error('游戏柜未打开真实游戏标签');
      page = game;
      page.on('pageerror', error => info.errors.push(String(error)));
      await page.bringToFront();
      await page.locator(shot.gameplay.ready).first().waitFor({ timeout: 12_000 });
      info.gameplayUrl = page.url();
      await captureStage('实玩', shot.actions, seconds - shot.gameplay.seconds, shot.gameplay.seconds);
    } else if (shot.football) {
      const actionSeconds = seconds - 4;
      const approachFulltime = () => page.waitForFunction(() => window.__debug.state().minute >= 75 ||
        !document.querySelector('#reportBtn')?.disabled, undefined, { timeout: 300_000 });
      // 两个拍次各录一个 60 秒窗口，分别覆盖比赛起始与自然终场附近。
      if (alternate) await approachFulltime();
      await captureStage('球赛', alternate ? shot.altActions ?? shot.actions : shot.actions, actionSeconds, 0);
      // 比赛自然运行。只在接近哨响时取战报镜头，绝不拨快比赛时钟。
      await approachFulltime();
      await action({ waitFor: 'report', timeout: 60, required: true });
      await action({ click: '#reportBtn:enabled', timeout: 3.5, required: true });
      await action({ waitFor: 'visible', selector: '#report:not([hidden]) img:not([hidden])', timeout: 5, required: true });
      await captureStage('战报', [{ at: .15, inspect: 'match-report', selector: '#report:not([hidden]) img:not([hidden])' }], 4, actionSeconds);
    } else if (shot.entry) {
      const intro = 2 * barSeconds;
      venueWaitStarted = Date.now();
      await captureStage('外景', shot.entry(barSeconds), intro, 0);
      stageOffset = intro;
      for (const step of shot.interior) await action(step);
      await captureStage('室内', shot.actions, seconds - intro, intro);
    } else {
      const steps = (alternate ? shot.altActions ?? shot.actions : shot.actions).map(step => alternate && shot.alternate?.[step.key]
        ? { ...step, ...shot.alternate[step.key] } : step);
      if (alternate && shot.alternateActions) steps.push(...shot.alternateActions);
      steps.sort((a, b) => a.at - b.at);
      await captureStage('镜头', steps, seconds, 0, shot.boot);
    }
    info.captureUi ??= await page.locator('html[data-promo-capture]').count() > 0;
    if (!shot.entry && !shot.rewind) {
      const stage = recorded[0];
      const broadcasts = await page.evaluate(() => window.__debug?.promoBroadcasts?.() ?? []);
      for (const event of broadcasts) {
        const shown = Date.parse(event.shownAt);
        if (shown < stage.end - seconds * 1000 || shown > stage.end) continue;
        info.events.push({ ...event, source: '城市广播', at: fmt(seconds + (shown - stage.end) / 1000) });
        info.liveEventCaptured ||= event.live;
      }
    }
    await context.close();
    const parts = recorded.map(({ recorder: stage, label, length }, index) => {
      const file = 'part-' + index + '.mov';
      return { label, length, file, ...stage.finish(join(work, file), length) };
    });
    const count = parts.reduce((total, part) => total + part.frames, 0);
    info.recording = { frames: count, fps: fmt(count / seconds), parts };
    const inProgress = join(work, 'take.mov');
    if (parts.length === 1) renameSync(join(work, parts[0].file), inProgress);
    else {
      const list = join(work, 'take.ffconcat');
      writeFileSync(list, parts.map(part => 'file ' + part.file).join('\n') + '\n');
      ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', inProgress]);
    }
    renameSync(inProgress, join(dir, name + '.mov'));
    info.result = info.actions.some(entry => entry.result !== 'ok' || entry.fallback) || info.errors.length ? 'partial' : 'ok';
  } catch (error) {
    info.result = 'failed';
    info.errors.push(error.message.split('\n').slice(0, 3).join(' '));
    failed = true;
  } finally {
    clearInterval(focusCheck);
    if (!started && recorder) await recorder.stop().catch(() => {});
    await context.close().catch(() => {});
    rmSync(work, { recursive: true, force: true });
    writeFileSync(join(dir, name + '.json'), JSON.stringify(info, null, 2) + '\n');
    const result = { ok: '通过', partial: '部分完成', failed: '失败' }[info.result];
    const frames = info.recording ? info.recording.fps + ' 帧/秒' : '无帧率';
    console.log(name, result, frames, info.captureUi ? '录制 HUD' : '常规 HUD');
    for (const entry of info.actions.filter(entry => entry.reason)) console.log('  ', entry.reason);
    for (const error of info.errors) console.log('  ', error);
  }
}

try {
  if (requested === 'S6') {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const meta = { blockedWrites: 0 };
      await configureContext(context, meta);
      const page = await context.newPage();
      await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 35_000 });
      activity = await activityOrder(page, venues);
      ids = activity.map(item => 'S6:' + item.venue);
      writeFileSync(join(output, 's6-activity.json'), JSON.stringify(activity, null, 2) + '\n');
    } finally { await context.close(); }
  }
  for (const id of ids) await record(id);
} finally {
  await browser.close();
}
if (failed) process.exitCode = 1;
