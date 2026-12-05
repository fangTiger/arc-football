// 离线验收。主网、测试网和本地地址代理均在浏览器里拦截。
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { MATCH_SECONDS, NETS, USDC_NATIVE_LOG } from '../src/config.js';
import { REGISTRY, ROLES } from '../src/city/registry.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const shots = root + 'output/city-map-e2e/';
const mintShots = root + 'output/venue-mint-c/';
const logFile = root + 'log/e2e-city_2026-12-05.log';
mkdirSync(shots, { recursive: true });
mkdirSync(root + 'log', { recursive: true });
writeFileSync(logFile, '');
await import('../tools/check-bundle.mjs');
function log(message, data) {
  const line = data === undefined ? message : message + ' ' + JSON.stringify(data);
  console.log(line);
  appendFileSync(logFile, line + '\n');
}

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
const rpcOrigins = new Set(Object.values(NETS).map(net => new URL(net.rpc).origin));
const mock = {
  eth_blockNumber: '0x100',
  eth_getLogs: [],
  eth_feeHistory: { oldestBlock: '0xf7', gasUsedRatio: Array(10).fill(0.6) },
  eth_getTransactionReceipt: { gasUsed: '0x5208', effectiveGasPrice: '0x1', status: '0x1' },
};
const rpcCalls = {};
const unexpected = [];
const failures = [];
const cityChunk = /\/assets\/city-[^/]+\.(?:js|css)$/;
const forbidden = USDC_NATIVE_LOG.toLowerCase();
const server = await preview({ root, preview: { host: '127.0.0.1', port: 8962, strictPort: true } });
const base = 'http://127.0.0.1:8962';
let browser;

async function open(page, query = '') {
  await page.goto(base + '/' + query, { waitUntil: 'load' });
}

async function test(name, scenario, { webgl2 = true, respond = () => undefined, ...options } = {}) {
  const context = await browser.newContext({ viewport: desktop, serviceWorkers: 'block', ...options });
  const errors = [];
  const chunks = new Set();
  try {
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (rpcOrigins.has(url.origin) && request.method() === 'POST') {
        const { id, method, params } = request.postDataJSON();
        rpcCalls[method] = (rpcCalls[method] ?? 0) + 1;
        if (!name.startsWith('旧链接 ?addr=') && JSON.stringify(params ?? []).toLowerCase().includes(forbidden)) unexpected.push('RPC 尝试读取原生 USDC 日志');
        if (!Object.hasOwn(mock, method)) {
          unexpected.push('缺少 RPC 模拟响应 ' + method);
          return route.abort();
        }
        return route.fulfill({ json: { jsonrpc: '2.0', id, result: respond(method, params) ?? mock[method] } });
      }
      if (url.origin === base && url.pathname === '/api/transfers') {
        // 模拟代理不可用，让旧地址链接走已拦截的 RPC 回退。
        return route.fulfill({ status: 503, json: { error: 'offline' } });
      }
      if (url.origin === base && ['GET', 'HEAD'].includes(request.method()) && !url.pathname.startsWith('/api/')) {
        if (/\.(js|css)$/.test(url.pathname)) chunks.add(url.pathname);
        return route.continue();
      }
      unexpected.push('已阻断未配置的请求 ' + url.origin + url.pathname);
      return route.abort();
    });
    await context.addInitScript(webgl2 => {
      window.__cityE2E = { webgl2: 0, feeHistory: 0 };
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (type === 'webgl2' && !webgl2) return null;
        const context = getContext.call(this, type, ...args);
        if (type === 'webgl2' && context) window.__cityE2E.webgl2++;
        return context;
      };
      const fetch = window.fetch;
      window.fetch = function (input, init) {
        if (typeof init?.body === 'string' && /"method"\s*:\s*"eth_feeHistory"/.test(init.body)) window.__cityE2E.feeHistory++;
        return fetch.call(this, input, init);
      };
      localStorage.setItem('arc-city-hints', 'seen');
    }, webgl2);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await scenario(page, chunks);
    assert.deepEqual(errors, [], '页面错误');
    log('通过 ' + name);
  } catch (error) {
    failures.push(name);
    log('失败 ' + name + '\n' + error.stack);
  } finally {
    await context.close();
  }
}

const place = page => page.evaluate(() => window.__debug.place());
const state = page => page.evaluate(() => window.__debug.state());
const counters = page => page.evaluate(() => window.__cityE2E);
const screenshot = (page, name) => page.screenshot({ path: shots + name + '.png', animations: 'disabled' });
const settled = (page, id) => page.waitForFunction(id => {
  const place = window.__debug?.place?.();
  return place?.current === id && !place.transition;
}, id);
const visible = (page, selector) => page.locator(selector).waitFor({ state: 'visible' });
const escape = page => page.keyboard.press('Escape');
const stadiumPin = page => page.locator('.city-pin').filter({ hasText: 'Central Stadium' });
const mintEntry = page => page.locator('.city-panel .city-primary').click();
function noCityChunks(chunks) {
  assert.deepEqual([...chunks].filter(path => cityChunk.test(path)), [], '意外加载城市分块');
}
function budget(render, quality, calls, triangles, label) {
  log(label, render);
  assert.equal(render.quality, quality);
  assert.ok(render.calls > 0 && render.calls <= calls, '绘制调用超出预算');
  assert.ok(render.triangles > 0 && render.triangles <= triangles, '三角面超出预算');
}
function stableMemory(samples, label) {
  log(label, samples);
  for (const field of ['geometries', 'textures']) {
    const first = samples[0][field];
    assert.ok(first > 0);
    for (const sample of samples) assert.ok(Math.abs(sample[field] - first) / first <= 0.05, field + ' 偏离基线超过 5%');
  }
}
async function sampleMemory(page) {
  // 到达后再等一帧，确保已经记录当前场景的绘制信息。
  return page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => {
    const { geometries, textures } = window.__debug.place().render;
    resolve({ geometries, textures, heap: performance.memory?.usedJSHeapSize ?? null });
  })));
}

try {
  const macChrome = homedir() + '/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
  const executablePath = process.env.CITY_E2E_CHROMIUM || (existsSync(macChrome) ? macChrome : undefined);
  const args = ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  browser = await chromium.launch({ executablePath, headless: true, args });

  const mintRpc = mintMock();
  await test('造币厂离线验收', page => verifyMint(page, mintRpc), { respond: mintRpc.respond });

  await test('减少动态效果仍加载 3D，钟楼只更新数字', async (page, chunks) => {
    await open(page, '?place=map&lite&lang=en');
    await settled(page, 'map');
    assert.ok([...chunks].some(path => cityChunk.test(path)), '应加载 3D 城市');
    assert.ok((await place(page)).render.calls > 0, '应绘制 3D 城市');
    const heart = page.locator('.city-heart');
    await heart.filter({ hasText: '#256' }).waitFor();
    try {
      mock.eth_blockNumber = '0x103';
      await heart.filter({ hasText: '#259' }).waitFor();
      assert.equal(await heart.evaluate(node => node.getAnimations().length), 0, '区块徽标不闪烁');
    } finally {
      mock.eth_blockNumber = '0x100';
    }
  }, { reducedMotion: 'reduce' });

  await test('无 WebGL2 时城市路由只显示提示', async (page, chunks) => {
    for (const [query, message] of [
      ['?place=map&lang=zh', '需要支持 WebGL2 的浏览器'],
      ['?place=mint&lang=en', 'A browser with WebGL2 is required'],
    ]) {
      await open(page, query);
      await visible(page, '#webgl-notice');
      assert.equal((await page.locator('body').innerText()).trim(), message);
      noCityChunks(chunks);
      assert.ok(![...chunks].some(path => /^\/assets\/(?:registry|construction)-/.test(path)), '不应加载场所分块');
    }
    await open(page, '?lang=en');
    await visible(page, '#board');
    assert.equal(await page.locator('#webgl-notice').innerText(), 'The 3D view requires WebGL2');
    await page.locator('#city-entry').click();
    await page.getByText('A browser with WebGL2 is required', { exact: true }).waitFor();
    assert.equal(await page.locator('#board').isVisible(), false);
    await page.goBack();
    await visible(page, '#board');
    noCityChunks(chunks);
  }, { webgl2: false });

  await test('手机低档预算和底部抽屉', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    budget((await place(page)).render, 'low', 150, 150000, '390×844 低档总览');
    await screenshot(page, 'map-mobile');
    await open(page, '?place=map&focus=mint&lang=zh');
    await visible(page, '.city-panel');
    await page.locator('.city-panel').evaluate(panel => Promise.all(panel.getAnimations().map(animation => animation.finished)));
    const drawer = await page.locator('.city-panel').boundingBox();
    log('手机场所抽屉', drawer);
    assert.ok(drawer.y > phone.height / 2 && drawer.y + drawer.height <= phone.height);
    assert.ok(drawer.x >= 0 && drawer.x + drawer.width <= phone.width);
    const brand = await page.locator('.city-brand').boundingBox();
    const heartbeat = await page.locator('.city-heart').boundingBox();
    assert.ok(brand.y + brand.height <= heartbeat.y, '区块徽标与返回总览按钮重叠');
    await screenshot(page, 'map-mobile-drawer');
  }, { viewport: phone, hasTouch: true, isMobile: true });

  for (const query of ['', '?addr=0x0000000000000000000000000000000000001234&view=full', '?tv', '?lang=zh', '?net=testnet', '?capture']) {
    await test('旧链接 ' + (query || '/'), async (page, chunks) => {
      await open(page, query);
      await settled(page, 'stadium');
      await visible(page, '#board');
      await visible(page, '#gl');
      if (!query) {
        await escape(page);
        assert.equal((await place(page)).current, 'stadium');
        const remaining = await page.evaluate(() => Math.max(0, 10000 - performance.now()));
        await page.waitForTimeout(remaining);
      }
      if (query.startsWith('?addr')) await page.waitForFunction(() => window.__debug.lookup().expanded);
      if (query === '?tv') assert.equal(await page.locator('#city-entry').isVisible(), false);
      if (query === '?lang=zh') assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN');
      if (query === '?net=testnet') assert.equal((await place(page)).route.params.net, 'testnet');
      if (query === '?capture') assert.equal(await page.locator('#city-entry').count(), 0);
      noCityChunks(chunks);
    });
  }

  await test('高档地图、历史记录、进场帧预算、Esc、60 秒比赛连续、体育场循环', async (page, chunks) => {
    await open(page, '?place=map&lang=en');
    await settled(page, 'map');
    await visible(page, '.city-pulse');
    budget((await place(page)).render, 'high', 280, 300000, '高档总览');
    assert.ok([...chunks].some(path => cityChunk.test(path)), '应加载 3D 城市');
    assert.ok(![...chunks].some(path => /\/construction-/.test(path)), '未进入室内时不加载室内分块');
    await screenshot(page, 'map-desktop');
    // 用页面真实 rAF 时间戳，覆盖过渡开始前一帧到结束帧；着色器由页面正常预热。
    await page.evaluate(() => {
      const gaps = window.__cityE2E.entryFrames = [];
      let last, entering = false;
      function frame(now) {
        const transition = window.__debug.place().transition;
        const active = transition?.from === 'map' && transition.to === 'stadium';
        if ((active || entering) && last !== undefined) gaps.push(now - last);
        if (entering && !active) return;
        entering ||= active;
        last = now;
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    await stadiumPin(page).click();
    await settled(page, 'stadium');
    const gaps = await page.evaluate(() => window.__cityE2E.entryFrames);
    const maxFrameMs = Math.max(...gaps);
    log('1440×900 体育场进场 rAF', { frames: gaps.length, maxFrameMs });
    assert.ok(gaps.length > 0 && maxFrameMs < 25, '体育场进场单帧须短于 25 ms');

    await page.goBack();
    await settled(page, 'map');
    assert.equal(new URL(page.url()).searchParams.get('place'), 'map');
    const stadiumSamples = [];
    await page.goForward();
    await settled(page, 'stadium');
    assert.equal(new URL(page.url()).searchParams.has('place'), false);

    await page.evaluate(() => window.__debug.inject([{
      from: '0x' + '7'.repeat(39) + '1', to: '0x' + '7'.repeat(39) + '3',
      amount: 25, hash: '0x' + 'a'.repeat(64),
    }]));
    await page.locator('#feed button').first().click();
    await visible(page, '#card');
    await escape(page);
    assert.equal(await page.locator('#card').isVisible(), false);
    assert.equal((await place(page)).current, 'stadium');
    await escape(page);
    await settled(page, 'map');

    const clock = () => page.evaluate(() => ({ t: performance.now(), ...window.__debug.state() }));
    const before = await clock();
    // 使用 60 秒真实时间，期间注入一笔动作，再检查挂起时已经处理完毕。
    await page.evaluate(() => window.__debug.inject([{
      from: '0x' + '6'.repeat(39) + '1', to: '0x' + '6'.repeat(39) + '3',
      amount: 30, hash: '0x' + 'b'.repeat(64),
    }]));
    await page.waitForTimeout(60000);
    const away = await clock();
    assert.equal((await place(page)).scenes.stadium, 'suspended');
    assert.equal(away.seen, before.seen + 1);
    assert.equal(away.anim, null);
    assert.equal(away.queue, 0);
    await stadiumPin(page).click();
    await settled(page, 'stadium');
    const after = await clock();
    const expected = (after.t - before.t) / 1000 * 90 / MATCH_SECONDS;
    log('比赛时钟与动作', { before: before.minute, away: away.minute, after: after.minute, expected, awaySeconds: (away.t - before.t) / 1000, seen: [before.seen, away.seen, after.seen] });
    assert.equal(after.match, before.match);
    assert.ok(away.minute > before.minute && Math.abs(after.minute - before.minute - expected) <= 1);
    assert.equal(after.seen, away.seen);
    assert.equal(after.anim, null);
    await escape(page);
    await settled(page, 'map');

    // 独立于长时间离开用例，保留连续十次往返的每一次样本。
    for (let index = 0; index < 10; index++) {
      await stadiumPin(page).click();
      await settled(page, 'stadium');
      await escape(page);
      await settled(page, 'map');
      stadiumSamples.push(await sampleMemory(page));
    }
    stableMemory(stadiumSamples, '体育场十次往返的地图资源和堆（字节）');
    assert.equal((await counters(page)).webgl2, 1);
    assert.equal((await state(page)).queue, 0);
    await enterMint(page, chunks, stadiumSamples);
  });

  await test('汇兑所深链与英文地图', async page => {
    await open(page, '?place=map&focus=fx&lang=en');
    await settled(page, 'map');
    assert.equal((await place(page)).route.focus, 'fx');
    await visible(page, '.city-panel');
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.match(await page.locator('.city-panel h2').textContent(), /Night Exchange/);
    assert.match(await page.locator('.city-brand h1').textContent(), /Arc Night City/);
    const districts = await page.locator('.city-district').allTextContents();
    assert.deepEqual(districts.sort(), ['Civic', 'Financial', 'Harbor', 'Market'].map(name => name + ' District'));
    assert.match(await page.locator('.city-pulse').innerText(), /Block time/);
    await screenshot(page, 'map-fx-en');
    // 钟楼说明也跟随语言。
    await page.locator('.city-heart').click();
    await visible(page, '.city-panel .city-about');
    assert.match(await page.locator('.city-about').innerText(), /data|USDC/i);
  });

  await test('未知场所提示', async page => {
    await open(page, '?place=nowhere&lang=zh');
    await settled(page, 'map');
    await visible(page, '.city-notice');
    assert.match(await page.locator('.city-notice').innerText(), /没有这个场所/);
  });

  await test('关闭城市开关', async (page, chunks) => {
    await open(page, '?place=map&__e2e_city_disabled');
    await settled(page, 'stadium');
    await visible(page, '#board');
    assert.equal(await page.locator('#city-entry').count(), 0);
    noCityChunks(chunks);
  });

  await test('TV 地图', async page => {
    await open(page, '?tv&place=map');
    await settled(page, 'map');
    for (const selector of ['.city-brand h1', '.city-pulse', '.city-disclaimer']) await visible(page, selector);
    for (const selector of ['.city-panel', '.city-heart', '.city-tour', '#board']) {
      assert.equal(await page.locator(selector).isVisible(), false, selector);
    }
    await screenshot(page, 'map-tv');
  });

  await test('钟楼 120 秒节流', async page => {
    const first = rpcCalls.eth_feeHistory ?? 0;
    await page.clock.install();
    await open(page, '?place=map');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__cityE2E.feeHistory > 0);
    const start = await page.evaluate(() => performance.now());
    // 以 6 秒为步长推进浏览器时钟，每轮都让页面处理应触发的计时器和动画帧。
    for (let round = 0; round < 20; round++) await page.clock.fastForward(6000);
    const { elapsed, calls } = await page.evaluate(start => ({
      elapsed: performance.now() - start, calls: window.__cityE2E.feeHistory,
    }), start);
    log('钟楼模拟时长与请求次数', { elapsed, calls });
    assert.ok(elapsed >= 120000 && calls > 0 && calls <= 3);
    assert.equal((rpcCalls.eth_feeHistory ?? 0) - first, calls);
  });
} finally {
  await browser?.close();
  await server.close();
  log('模拟 RPC 请求，已放行的公网请求为 0', rpcCalls);
  assert.deepEqual(unexpected, [], '出现未配置或禁止的网络请求');
  assert.deepEqual(failures, [], '城市端到端验收失败');
}

function mintMock() {
  const { contracts, events } = REGISTRY.mainnet;
  const topics = Object.fromEntries(Object.entries(events).map(([topic, event]) => [event, topic]));
  const tokens = Object.fromEntries(Object.entries(contracts).map(([address, token]) => [token.symbol, address]));
  const messenger = Object.keys(ROLES.mainnet).find(address => ROLES.mainnet[address].name === 'TokenMessengerV2');
  const hex = n => '0x' + n.toString(16);
  const address = n => '0x' + n.toString(16).padStart(64, '0');
  const wallet = address(0x1234), minter = address(0x4321), zero = address(0);
  const logs = [];
  let head = 24_000;
  return {
    add(at, actions) {
      head++;
      actions.forEach(([kind, token, amount], index) => {
        const log = { address: tokens[token], data: address(amount * 1_000_000), blockNumber: hex(head),
          blockTimestamp: hex(Math.floor(at / 1000)), transactionHash: address(head * 100 + index), removed: false };
        const mint = kind === 'Mint';
        logs.push(
          { ...log, logIndex: hex(index * 2), topics: [topics[kind], ...(mint ? [minter, wallet] : [wallet])] },
          { ...log, logIndex: hex(index * 2 + 1), topics: [topics.Transfer, ...(mint ? [zero, wallet] : [wallet, zero])] },
        );
      });
    },
    respond(method, params) {
      if (method === 'eth_blockNumber') return hex(head);
      if (method === 'eth_getTransactionReceipt') {
        return { ...mock[method], logs: [{ address: messenger, logIndex: '0xe' }] };
      }
      if (method !== 'eth_getLogs') return;
      const filter = params[0];
      return logs.filter(item => Number(item.blockNumber) >= Number(filter.fromBlock) &&
        Number(item.blockNumber) <= Number(filter.toBlock) &&
        [filter.address].flat().includes(item.address) && [filter.topics[0]].flat().includes(item.topics[0]));
    },
  };
}

async function verifyMint(page, rpc) {
  mkdirSync(mintShots, { recursive: true });
  const boundary = Date.parse('2026-12-06T21:50:00Z');
  await page.clock.install({ time: boundary - 120_000 });
  const mint = () => page.evaluate(() => window.__debug.venue('mint'));
  const rows = page.locator('.venue-feed-row');
  const detail = page.locator('.venue-detail');
  const numbers = () => page.locator('.venue-scoreboard dd').allTextContents();
  const waitForActions = count => page.waitForFunction(count =>
    window.__debug.venue('mint')?.actions === count, count);
  const now = () => page.evaluate(() => Date.now());
  const enter = async () => { await mintEntry(page); await settled(page, 'mint'); };
  const map = async () => { await escape(page); await settled(page, 'map'); };

  await open(page, '?place=map&lang=zh');
  await settled(page, 'map');
  const overview = (await place(page)).render;
  budget(overview, 'high', 280, 300000, '阶段 C 地图总览');
  await page.screenshot({ path: mintShots + '10-map-overview.png', animations: 'disabled' });
  await focusMint(page);
  await visible(page, '.city-panel .city-primary');
  // 等聚焦镜头完成，再截取厂房近景。
  await page.waitForTimeout(1850);
  const near = (await place(page)).render;
  await page.screenshot({ path: mintShots + '09-map-near.png', animations: 'disabled' });
  await enter();
  await page.waitForFunction(() => window.__debug.venue('mint')?.backfill.status === 'ready');
  const initial = await mint();
  log('阶段 C 造币厂初始调试状态', { actions: initial.actions, reasons: initial.reasons, backfill: initial.backfill });
  assert.ok(initial.shift && initial.totals && initial.reasons);
  const interior = (await place(page)).render;
  budget(interior, 'high', 280, 300000, '阶段 C 造币厂高档默认机位');
  writeFileSync(mintShots + 'render-stats.json', JSON.stringify({ near, overview, interior }, null, 2) + '\n');

  rpc.add(await now(), [['Mint', 'USDC', 250_000], ['Burn', 'USDC', 125_000], ['Mint', 'EURC', 50_000]]);
  await page.clock.fastForward(6000);
  await waitForActions(3);
  assert.equal(await rows.count(), 3);
  const score = (await numbers()).slice(0, 4);
  assert.deepEqual(score, ['250,000 USDC / 50,000 EURC', '125,000 USDC / 0 EURC',
    '+125,000 USDC / +50,000 EURC', '+125,000 USDC / +50,000 EURC']);
  log('阶段 C 三笔实时流水与记分', { rows: await rows.count(), score });

  await rows.filter({ hasText: '+250,000 USDC' }).click();
  assert.equal(await detail.locator('h3').first().textContent(), '铸造详情');
  await detail.getByText(/TokenMessengerV2.*日志 #14/).waitFor();
  assert.deepEqual(await detail.locator('dt').allTextContents(),
    ['类型', '金额', '代币', '接收方', '铸造方', '原因', '零地址转账交叉校验']);
  assert.match(await detail.innerText(), /未知铸造方 #1/);
  assert.match(await detail.innerText(), /跨链入城/);
  assert.match(await detail.innerText(), /一致/);
  assert.match(await detail.innerText(), /⌈log10 250000⌉ × 2 = 12/);
  const lookupLinks = await detail.locator('a[href*="addr="]').evaluateAll(links =>
    links.map(link => new URL(link.href).searchParams.get('addr')));
  assert.deepEqual(lookupLinks, ['0x' + '1234'.padStart(40, '0'), '0x' + '4321'.padStart(40, '0')]);
  assert.equal(await detail.locator('a[href*="/tx/"]').count(), 1);
  assert.equal(await detail.locator('a[href*="/block/"]').count(), 1);
  await escape(page);
  assert.equal(await detail.count(), 0);
  assert.equal((await place(page)).current, 'mint');
  await rows.filter({ hasText: '−125,000 USDC' }).click();
  assert.equal(await detail.locator('h3').first().textContent(), '销毁详情');
  assert.deepEqual(await detail.locator('dt').allTextContents(),
    ['类型', '金额', '代币', '销毁方', '原因', '零地址转账交叉校验']);
  assert.match(await detail.innerText(), /1\.15 × log10 125000/);
  log('阶段 C 详情卡', { titles: ['铸造详情', '销毁详情'], lookupLinks: lookupLinks.length, evidenceLog: 14 });
  await escape(page);

  // 暂停在换班前一秒，检查边界、报表内容和生成时的全部网络请求。
  await page.clock.pauseAt(boundary - 1000);
  const reportButton = page.locator('.venue-shift-report');
  assert.equal(await reportButton.count(), 0);
  await page.clock.fastForward(1000);
  await visible(page, '.venue-shift-report');
  const shifted = await mint();
  assert.equal(shifted.shift.start, boundary);
  assert.equal(shifted.shift.history.at(-1).empty, false);
  assert.deepEqual((await numbers()).slice(0, 3), Array(3).fill('0 USDC / 0 EURC'));
  const reportRequests = [];
  const record = request => reportRequests.push(request.url());
  page.on('request', record);
  try {
    await reportButton.evaluate(button => button.click());
    const report = page.locator('#report[data-venue-report] img');
    await report.waitFor();
    const image = await report.evaluate(async img => { await img.decode(); return [img.naturalWidth, img.naturalHeight]; });
    assert.deepEqual(image, [1200, 675]);
    log('阶段 C 换班报表', { shiftStart: shifted.shift.start, image, requests: reportRequests.length });
    assert.deepEqual(reportRequests, []);
  } finally { page.off('request', record); }
  await escape(page);
  assert.equal((await place(page)).current, 'mint');
  await page.clock.resume();

  await rows.filter({ hasText: '+250,000 USDC' }).click();
  await escape(page);
  assert.equal(await detail.count(), 0);
  assert.equal((await place(page)).current, 'mint');
  await map();
  const leftAt = await now(), played = (await mint()).animation.played;
  rpc.add(leftAt, [['Mint', 'USDC', 1000], ['Mint', 'USDC', 2000]]);
  for (let step = 0; step < 5; step++) await page.clock.fastForward(6000);
  await waitForActions(5);
  assert.ok((await now()) - leftAt >= 30_000);
  await enter();
  assert.deepEqual((await numbers()).slice(0, 4), ['3,000 USDC / 0 EURC', '0 USDC / 0 EURC',
    '+3,000 USDC / 0 EURC', '+128,000 USDC / +50,000 EURC']);
  const reentered = await mint();
  assert.deepEqual(reentered.animation, { played, queued: 0, effects: 0, coins: 0 });
  log('阶段 C 离场入账与重入', { rows: reentered.actions, minted: reentered.shift.totals.USDC.minted,
    elapsed: (await now()) - leftAt, animation: reentered.animation });

  // 15 笔在同一轮进入队列。最后四笔包含被容量上限裁掉的硬币。
  rpc.add(await now(), Array.from({ length: 15 }, (_, index) =>
    [index === 14 ? 'Burn' : 'Mint', 'USDC', 100_000 + index]));
  await page.clock.fastForward(6000);
  await waitForActions(20);
  await rows.filter({ hasText: '−100,014 USDC' }).click();
  const merged = detail.getByRole('list', { name: '连冲合并 4 个动作' });
  assert.equal(await merged.getByRole('button').count(), 4);
  for (let amount = 100_011; amount <= 100_013; amount++) {
    await merged.getByRole('button', { name: new RegExp('\\+' + amount.toLocaleString('en-US') + ' USDC') }).click();
    assert.match(await detail.innerText(), new RegExp('⌈log10 ' + amount + '⌉ × 2 = 12'));
  }
  await merged.getByRole('button', { name: /−100,014 USDC/ }).click();
  assert.match(await detail.innerText(), /1\.15 × log10 100014/);
  log('阶段 C 连冲逐笔公式', { members: 4, batch: 15 });
  await escape(page);
  await map();

  // 初次进场会加载常驻资源，循环检查使用已预热的地图作为基线。
  const samples = [await sampleMemory(page)];
  for (let index = 0; index < 5; index++) {
    await enter();
    await map();
    samples.push(await sampleMemory(page));
  }
  stableMemory(samples, '阶段 C 造币厂五次往返的地图资源');
  const { webgl2 } = await counters(page);
  assert.equal(webgl2, 1);
  log('阶段 C WebGL2 上下文', webgl2);
}

async function focusMint(page) {
  // 用浏览器同文档历史导航模拟带焦点的深链，保留本页唯一的 WebGL 上下文。
  await page.evaluate(() => {
    const url = new URL(location.href);
    url.searchParams.set('focus', 'mint');
    history.pushState(history.state, '', url);
    dispatchEvent(new PopStateEvent('popstate'));
  });
}

async function enterMint(page, chunks, stadiumSamples) {
  const samples = [];
  await focusMint(page);
  await page.locator('.city-panel h2').filter({ hasText: 'The Mint' }).waitFor();
  assert.ok(![...chunks].some(path => /\/construction-/.test(path)), '聚焦时不加载室内分块');
  for (let index = 0; index < 3; index++) {
    await mintEntry(page);
    await settled(page, 'mint');
    if (index === 0) {
      budget((await place(page)).render, 'high', 280, 300000, '造币厂车间');
      await screenshot(page, 'mint-interior');
    }
    await escape(page);
    await settled(page, 'map');
    assert.equal((await place(page)).route.focus, 'mint');
    samples.push(await sampleMemory(page));
  }
  // 首次加载室内会占用常驻显存，室内循环以首次返回时的资源数为基线。
  stableMemory(samples, '造币厂三次往返的地图资源和堆（字节）');
  const heaps = [...stadiumSamples, ...samples].map(sample => sample.heap);
  if (heaps.every(Number.isFinite)) {
    assert.ok(heaps.some((heap, index) => index > 0 && heap < heaps[index - 1]), 'JS 堆持续单调增长');
  } else log('浏览器未提供 performance.memory');
  const { webgl2 } = await counters(page);
  log('全部往返后 WebGL2 成功次数', webgl2);
  assert.equal(webgl2, 1);
}
