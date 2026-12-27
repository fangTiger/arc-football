import { houseScenarios } from './e2e-xmas-house.mjs';
import { xmasEntryScenarios } from './e2e-xmas-entry.mjs';
import { shortHex } from '../src/ui/hex-chip.js';
import { extendedRecentFixtures, postIn } from './fixtures/recent.mjs';
import { parsePost } from '../src/venue/post/rules.js';
import { abiName as launchpadAbiName, fixtures as launchpadLogs, hex as launchpadHex, initialHead as launchpadHead,
  launchTopics, liveLaunch, metadata as launchpadMetadata, sender as launchpadSender, stamp as launchpadStamp,
  start as launchpadStart, tokens as launchpadTokens } from './fixtures/launchpad/logs.mjs';
import { WORKSHOP_FILTER } from '../src/venue/workshop/filters.js';
import { LENDING_CONTRACT, MARKET_PARAMS, MARKET_STATE, parseLending } from '../src/venue/lending/filters.js';
import { BRIDGE as BRIDGE_PLACE, LAYOUT } from '../src/world/catalog.js';
import { storyArt } from '../src/world/story-art-data.js';
import { loadFixedFacilities } from '../src/venue/fixed-facilities.js';
import { AGENT_FILTERS, AGENT_REGISTRIES, AGENT_TOPICS } from '../src/venue/agents/filters.js';
import { collection as gallerySeries, mintLog as galleryLog, word as galleryWord } from './fixtures/gallery/logs.mjs';
// 离线验收。主网、测试网和本地地址代理均在浏览器里拦截。
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { MULTICALL3 } from '../src/chain/multicall.js';
import { withDeadline } from '../src/chain/deadline.js';
import { MAINNET_RPC_URLS } from '../src/chain/rpc-pool.js';
import { isMulticall, mockMulticall, multicallItems } from './helpers/multicall.mjs';
import { reportBudgetOverages, warnOverBudget } from './helpers/render-budget.mjs';
import { MATCH_SECONDS, NETS, TRANSFER_TOPIC, USDC, USDC_NATIVE_LOG, ZERO } from '../src/config.js';
import { BRIDGE, REGISTRY, ROLES } from '../src/city/registry.js';
import { SWAP_V3, SWAP_V4, V4_MANAGER } from '../src/venue/bazaar/filters.js';
import { APPROVAL, PERMIT2, PERMIT2_APPROVAL } from '../src/venue/keys/filters.js';
import { CIRBTC, GOLD_FILTERS, GOLD_POOLS } from '../src/venue/gold/filters.js';
import { ACCOUNT_DEPLOYED, APARTMENT_FILTERS, ENTRY_POINT, USER_OPERATION } from '../src/venue/apartments/filters.js';
import { windowHash } from '../src/venue/apartments/rules.js';
import { INTENT_FILTER, intentTopic, POST_FILTER, postMapSample } from '../src/venue/post/filters.js';
import { EXCHANGE_FILTERS, INITIALIZE_V4 } from '../src/venue/exchange/filters.js';
import { hex as exchangeHex, listingLog, swapLog, POOL as EXCHANGE_POOL, TOKEN as EXCHANGE_TOKEN } from './fixtures/exchange/logs.mjs';
import { dockMapSample, MINT_V3 } from '../src/venue/dock/filters.js';
import { playableCabinets } from '../src/venue/arcade/catalog.js';
import { testCinema } from './e2e-city-cinema.mjs';
import { testAmbientMode } from './e2e-city-ambient.mjs';
import { testBridgeHold } from './e2e-city-bridge-hold.mjs';
import { testBeat } from './e2e-city-beat.mjs';
import { testOrbitBlades } from './e2e-city-orbit-blades.mjs';
import { testInteriors } from './e2e-city-interiors.mjs';
import { testStreets } from './e2e-city-streets.mjs';
import { testRemake } from './e2e-city-remake.mjs';
import { testWatchAddresses } from './e2e-city-watch.mjs';
import { TOKENS } from '../src/venue/venue-tokens.js';

const arcadeEntries = playableCabinets();
const arcadeGames = arcadeEntries.filter(entry => entry.group === 'game');
const arcadeBooths = arcadeEntries.filter(entry => entry.group === 'fortune');
const arcadeSlots = Math.max(6, arcadeGames.length + 1);
const arcadeEmptyIds = Array.from({ length: arcadeSlots - arcadeGames.length }, (_, i) => 'coming-' + (arcadeGames.length + i));
const arcadeCounter = lang => lang === 'zh'
  ? arcadeGames.length + ' 台街机 · ' + arcadeBooths.length + ' 个占卜亭在营业'
  : 'Games ' + arcadeGames.length + ' · Fortune booth ' + arcadeBooths.length;

const root = fileURLToPath(new URL('../', import.meta.url));
const shots = root + 'output/city-map-e2e/';
const fixShots = root + 'output/fix-a/';
const batchBShots = root + 'output/fix-b/';
mkdirSync(batchBShots, { recursive: true });
const batchBShot = (page, id) => page.screenshot({ path: batchBShots + id + '.png' });
mkdirSync(fixShots, { recursive: true });
const interactionShots = process.env.CITY_INTERACTION_SHOTS;
const guideShots = process.env.CITY_GUIDE_SHOTS;
const storyShots = process.env.CITY_STORY_SHOTS;
const rewindShots = process.env.CITY_REWIND_SHOTS;
const interactionShot = (page, name) => interactionShots && page.screenshot({ path: interactionShots + '/' + name + '.png' });
const uxShots = root + 'output/ux/';
const homeShots = root + 'output/home-map/';
const bridgeShots = root + 'output/venue-bridge-c/';
const mintShots = root + 'output/venue-mint-c/';
const vendingShots = root + 'output/venue-vending-c/';
const fxShots = root + 'output/venue-fx-c/';
const vaultShots = root + 'output/venue-vault-c/';
const marketShots = root + 'output/venue-bazaar-keys-c/';
const postShots = root + 'output/venue-post-b/';
const round2Shots = root + 'output/round2-a/';
mkdirSync(round2Shots, { recursive: true });
const round2Shot = (page, name) => page.screenshot({ path: round2Shots + name + '.png', animations: 'disabled' });
const round2BShots = root + 'output/round2-b/';
mkdirSync(round2BShots, { recursive: true });
const round2BShot = (page, name) => page.screenshot({ path: round2BShots + name + '.png', animations: 'disabled' });
const goldApartmentsShots = root + 'output/venue-gold-apartments-c/';
const logFile = root + 'log/e2e-city_2026-12-05.log';
mkdirSync(shots, { recursive: true });
mkdirSync(root + 'log', { recursive: true });
writeFileSync(logFile, '');
const { initialGzip, fxGzip, fxWithDependenciesGzip, vaultGzip, vaultWithDependenciesGzip, beforeVaultGzip, marketGzip, goldApartmentsGzip } =
  await import('../tools/check-bundle.mjs');
function log(message, data) {
  const line = data === undefined ? message : message + ' ' + JSON.stringify(data);
  console.log(line);
  appendFileSync(logFile, line + '\n');
}

const desktop = { width: 1440, height: 900 };
const eqnFixture = name => JSON.parse(readFileSync(new URL('./fixtures/newsstand/' + name + '.json', import.meta.url)));
const newsFixture = eqnFixture('news');
const newsChannels = eqnFixture('channels');
function newsResponse(url) {
  if (url.pathname.endsWith('/channels')) return newsChannels;
  const { items } = newsFixture;
  const query = url.searchParams.get('query');
  const limit = Number(url.searchParams.get('limit'));
  if (query === 'USDC') return { items: items.filter(item => [931, 930, 928].includes(item.no)) };
  if (url.searchParams.has('before')) return { items: [], next_cursor: null };
  return { items: items.slice(0, limit), next_cursor: limit === 1 ? null : newsFixture.next_cursor };
}
const phone = { width: 390, height: 844 };
const lookupEntryAddress = '0x' + '1234'.padStart(40, '0');
const rpcOrigins = new Set([...MAINNET_RPC_URLS, NETS.testnet.rpc].map(url => new URL(url).origin));
const mock = {
  eth_blockNumber: '0x100',
  eth_getBlockByNumber: { timestamp: '0x' + Math.floor(Date.now() / 1000).toString(16) },
  eth_getLogs: [],
  eth_feeHistory: { oldestBlock: '0xf7', gasUsedRatio: Array(10).fill(0.6) },
  eth_getTransactionByHash: null,
  eth_getTransactionCount: '0x0',
  eth_getBalance: '0x0',
  eth_getCode: '0x',
  eth_call: '0x',
  eth_getTransactionReceipt: { gasUsed: '0x5208', effectiveGasPrice: '0x1', status: '0x1' },
};
const rpcCalls = {};
const unexpected = [];
const failures = [];
const cityChunk = /\/assets\/city-[^/]+\.(?:js|css)$/;
const forbidden = USDC_NATIVE_LOG.toLowerCase();
// 回环端口默认由系统分配。使用 runner 加载配置，避免向 worktree 共用的 node_modules 写临时文件。
const port = Number(process.env.CITY_E2E_PORT ?? 0);
const externalBase = process.env.CITY_E2E_BASE;
const server = externalBase ? null : await preview({ root, configLoader: 'runner', preview: { host: '127.0.0.1', port, strictPort: true } });
const base = externalBase ? new URL(externalBase).origin : 'http://127.0.0.1:' + server.httpServer.address().port;
let browser;
// CITY_E2E_SHARD=1/3 只跑按顺序轮到的那三分之一，用于并行；全部分片合起来与不设时相同
const [shard, shards] = (process.env.CITY_E2E_SHARD ?? '1/1').split('/').map(Number);
assert.ok(shard >= 1 && shard <= shards, 'CITY_E2E_SHARD 格式应为 1/3');
let order = 0;

// 界面会按当天日期进入节日模式。没有指明节日参数的用例固定在平日，结果不随运行日期变化。
const ordinary = 'season-date=2026-08-01';
async function open(page, query = '') {
  // 不带参数的首页要核对网址原样，保持不动
  if (query && !/xmas|season-date|yule|play\.html/.test(query)) query += (query.includes('?') ? '&' : '?') + ordinary;
  await page.goto(base + '/' + query, { waitUntil: 'load' });
}

// 首次打开报告会按需加载同源的绘图代码分块；报告数据仍由场所状态提供，不算网络请求。
const isReportChunk = url => /^\/assets\/report-card-[\w-]+\.js$/.test(new URL(url).pathname);
async function test(name, scenario, { webgl2 = true, respond = () => undefined, respondNews = newsResponse, respondSourcify, respondTransfers, respondRecent, cinema = { mediaBase: '' }, skipCityHints = true, watchNative = false, idleOrbitMs, ...options } = {}) {
  const filters = process.env.CITY_E2E_FILTER?.split('|');
  if (filters && !filters.some(filter => name.includes(filter))) return;
  if (order++ % shards !== shard - 1) return;
  const context = await browser.newContext({ viewport: desktop, serviceWorkers: 'block', ...options });
  const errors = [];
  const chunks = new Set();
  try {
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === 'https://api.eqn.news' && request.method() === 'GET' &&
          ['/public/v1/news', '/public/v1/channels'].includes(url.pathname)) {
        return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: respondNews(url) });
      }
      if (url.origin === 'https://sourcify.dev' && request.method() === 'GET' && respondSourcify) {
        return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: respondSourcify(url) });
      }
      if (rpcOrigins.has(url.origin) && request.method() === 'POST') {
        const { id, method, params } = request.postDataJSON();
        rpcCalls[method] = (rpcCalls[method] ?? 0) + 1;
        if (!watchNative && !name.startsWith('旧链接 ?addr=') && JSON.stringify(params ?? []).toLowerCase().includes(forbidden)) unexpected.push('RPC 尝试读取原生 USDC 日志');
        if (!Object.hasOwn(mock, method)) {
          unexpected.push('缺少 RPC 模拟响应 ' + method);
          return route.abort();
        }
        const result = method === 'eth_call' && params[0]?.to?.toLowerCase() === MULTICALL3 && isMulticall(params[0])
          ? await respond(method, params) ?? await mockMulticall(params[0], arg => respond(method, [arg, params[1]]))
          : await respond(method, params);
        return route.fulfill({ json: { jsonrpc: '2.0', id, ...(result?.error
          ? { error: result.error } : { result: result ?? mock[method] }) } });
      }
      if (url.origin === base && url.pathname === '/api/recent') {
        const json = await respondRecent?.(url.searchParams);
        return route.fulfill(json ? { json } : { status: 503, json: { error: 'offline' } });
      }
      if (url.origin === base && url.pathname === '/api/transfers') {
        if (respondTransfers) return route.fulfill({ json: respondTransfers(url.searchParams) });
        // 模拟代理不可用，让旧地址链接走已拦截的 RPC 回退。
        return route.fulfill({ status: 503, json: { error: 'offline' } });
      }
      if (url.origin === base && /^\/audio\/xmas\/[^/]+\.mp3$/.test(url.pathname)) {
        return route.fulfill({ path: root + 'tests/fixtures/xmas-silence.mp3', contentType: 'audio/mpeg' });
      }
      if (url.origin === base && ['GET', 'HEAD'].includes(request.method()) && !url.pathname.startsWith('/api/')) {
        if (/\.(js|css)$/.test(url.pathname)) chunks.add(url.pathname);
        return route.continue();
      }
      unexpected.push('已阻断未配置的请求 ' + url.origin + url.pathname);
      return route.abort();
    });
    await context.addInitScript(({ webgl2, cinema, skipCityHints, idleOrbitMs }) => {
      window.__cityE2E = { webgl2: 0, feeHistory: 0, cinema, idleOrbitMs };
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
      if (skipCityHints) {
        try {
          localStorage.setItem('arc-city-hints', 'seen');
          localStorage.setItem('arc-city-guide-seen', 'seen');
        } catch { /* 跳过不透明来源。 */ }
      }
    }, { webgl2, cinema, skipCityHints, idleOrbitMs });
    context.on('page', tab => tab.on('pageerror', error => errors.push(error.message)));
    const page = await context.newPage();
    const last = await scenario(page, chunks);
    await checkCompactDetails(page.isClosed() ? last : page);
    assert.deepEqual(errors, [], '页面错误');
    log('通过 ' + name);
  } catch (error) {
    failures.push(name);
    log('失败 ' + name + '\n' + error.stack, errors.length ? { pageErrors: errors } : undefined);
  } finally {
    await context.close();
  }
}

async function checkCompactDetails(page) {
  const visibleDetails = page.locator('.venue-detail:visible, #card:visible');
  for (const text of await visibleDetails.evaluateAll(cards => cards.map(card => card.innerText))) {
    assert.doesNotMatch(text, /[0-9a-f]{40,}/i, '详情卡显示了完整地址或哈希');
  }
}
async function fixShot(page, name) {
  await checkCompactDetails(page);
  return page.screenshot({ path: fixShots + name + '.png', animations: 'disabled' });
}
const place = page => page.evaluate(() => window.__debug.place());
const state = page => page.evaluate(() => window.__debug.state());
const counters = page => page.evaluate(() => window.__cityE2E);
const screenshot = (page, name, animations = 'disabled') => page.screenshot({ path: shots + name + '.png', animations });
async function storyShot(page, name) {
  if (!storyShots) return;
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({ path: storyShots + '/' + name + '.png' });
}
async function storyImage(page, image, width = 720) {
  const path = '/stories/' + image + '-' + width + '.webp';
  await page.waitForFunction(({ path, width }) =>
    Array.from(document.images).some(node => node.currentSrc.endsWith(path) && node.naturalWidth === width &&
      (width !== 720 || node.closest('.story-art[data-loaded]'))), { path, width });
  await page.locator('img[src$="' + path + '"]').evaluate(node => node.decode());
}
async function lookupEntryShot(page, name) {
  const dir = process.env.CITY_LOOKUP_ENTRY_SHOTS;
  if (dir) await page.screenshot({ path: dir + '/' + name + '.png', animations: 'disabled' });
}
const pasteLookup = (page, text) => page.evaluate(text => {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  return !(document.activeElement ?? document.body).dispatchEvent(
    new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
  );
}, text);
const settled = (page, id) => page.waitForFunction(id => {
  const place = window.__debug?.place?.();
  // 直接打开链接时，加载画面要等写实画面换好才收起，之前点不到画布
  const boot = document.getElementById('city-boot')?.dataset.phase;
  return place?.current === id && !place.transition && !['download', 'build', 'frame'].includes(boot) &&
    (id !== 'xmas-house' || !document.querySelector('[data-house-loading]'));
}, id);
const visible = (page, selector) => page.locator(selector).waitFor({ state: 'visible' });
const escape = page => page.keyboard.press('Escape');
const stadiumPin = page => page.locator('.city-pin').filter({ hasText: 'Central Stadium' });
// 体育场和其他场所一样先聚焦：点标注只飞过去并弹介绍卡，再点“进入比赛”才进场。
async function focusStadium(page) {
  // 已经聚焦在体育场时再点标注会直接进场，这里只在未聚焦时点。
  if (new URL(page.url()).searchParams.get('focus') !== 'stadium') await stadiumPin(page).click();
  await page.waitForURL(url => url.searchParams.get('focus') === 'stadium');
  await page.locator('.city-panel .city-primary').waitFor();
}
async function enterStadium(page) {
  await focusStadium(page);
  await page.locator('.city-panel .city-primary').click();
}
const mintEntry = page => page.locator('.city-panel .city-primary').click();
const lighthouseDebug = page => page.evaluate(() => window.__debug.venue('lighthouse'));
const lighthouseRows = page => page.locator('[data-venue=lighthouse] .venue-feed-row');
const vendingDebug = page => page.evaluate(() => window.__debug.venue('vending'));
const vendingRows = page => page.locator('[data-venue=vending] .venue-feed-row');
const vendingReady = page => page.waitForFunction(() => window.__debug.venue('vending')?.backfill.status === 'ready');
const whaleAddress = n => '0x' + n.toString(16).padStart(40, '0');
function noCityChunks(chunks) {
  assert.deepEqual([...chunks].filter(path => cityChunk.test(path)), [], '意外加载城市分块');
}
function softBudget(render, calls, triangles, label) {
  assert.ok(render.calls > 0, label + ' 没有绘制调用');
  assert.ok(render.triangles > 0, label + ' 没有绘制三角面');
  warnOverBudget(render, calls, triangles, label);
}
function budget(render, quality, calls, triangles, label) {
  log(label, render);
  assert.equal(render.quality, quality);
  softBudget(render, calls, triangles, label);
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

const fxBoundary = Date.parse('2026-12-06T22:00:00Z');
const fxDebug = page => page.evaluate(() => window.__debug.venue('fx'));
const fxShot = (page, name) => page.screenshot({ path: fxShots + name + '.png', animations: 'disabled' });
const fxHead = (page, rpc) => page.waitForFunction(head => window.__debug.feed()?.lastBlock === head, rpc.head);
const fxRows = page => page.locator('[data-venue=fx] .venue-feed ol button');

const vaultBoundary = Date.parse('2026-12-06T21:00:00Z');
const vaultDebug = page => page.evaluate(() => window.__debug.venue('vault'));
const vaultRows = page => page.locator('[data-venue=vault] .venue-feed-row');
const vaultReady = page => page.waitForFunction(() => window.__debug.venue('vault')?.backfill.status === 'ready');
const vaultCityCount = (page, count) => page.waitForFunction(count => window.__debug.city().counts.vault === count, count);
const vaultEnter = page => enterMarket(page, 'vault');
const vaultExit = async page => { await escape(page); await settled(page, 'map'); };
const vaultField = (dialog, name) => dialog.getByText(name, { exact: true }).and(dialog.locator('dt'))
  .locator('xpath=following-sibling::dd[1]');

const marketDebug = (page, id) => page.evaluate(id => window.__debug.venue(id), id);
async function checkDrawerFraming(page, id) {
  const drawer = page.locator(`[data-venue=${id}] .venue-drawer`);
  const original = page.viewportSize();
  async function check() {
    await drawer.waitFor({ state: 'visible' });
    assert.equal(await drawer.getAttribute('data-collapsed'), 'false');
    const { x: drawerX } = await drawer.boundingBox();
    const { focusBounds } = await marketDebug(page, id);
    const size = page.viewportSize();
    log(`${id} 抽屉构图 ${size.width}×${size.height}`, { focusBounds, drawerX });
    assert.ok(focusBounds?.left > 8 && focusBounds.right < drawerX - 8, '场景主体两侧须留出至少 8 CSS 像素');
  }
  async function resize(size) {
    await page.setViewportSize(size);
    // 渲染器在 resize 事件中更新画布和镜头，等画布尺寸同步后再取投影。
    await page.waitForFunction(({ width, height }) => {
      const canvas = document.querySelector('#gl').getBoundingClientRect();
      return canvas.width === width && canvas.height === height;
    }, size);
  }
  await check();
  try {
    await resize({ width: 1280, height: 800 });
    await check();
  } finally {
    await resize(original);
  }
}
const marketRows = (page, id) => page.locator('[data-venue=' + id + '] .venue-feed-row');
const marketShot = (page, name) => page.screenshot({ path: marketShots + name + '.png', animations: 'disabled' });

try {
  const macChrome = homedir() + '/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
  const executablePath = process.env.CITY_E2E_CHROMIUM || (existsSync(macChrome) ? macChrome : undefined);
  const args = ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  // 有帧时间预算的场所采集实际帧间隔，其余场景继续使用默认刷新节奏。
  const frameArgs = [...args, '--disable-gpu-vsync', '--disable-frame-rate-limit'];
  browser = await chromium.launch({ executablePath, headless: true, args: rewindShots ? args : frameArgs });
  const xmasAsset = JSON.parse(readFileSync(root + 'dist/.vite/manifest.json'))['src/season/xmas/index.js']?.file;
  await test('节日季：平安夜进站即完整节日画面、雪切回雨和重新挂树', async page => {
    const shaderErrors = [];
    page.on('console', message => {
      if (/WebGLProgram: Shader Error/.test(message.text())) shaderErrors.push(message.text());
    });
    await open(page, '?place=map&season-date=2026-12-24T18:00:00');
    await settled(page, 'map');
    assert.equal(await page.evaluate(() => window.__debug.season().phase), 'christmas-eve');
    await page.locator('#city-boot[data-phase=ready]').waitFor({ state: 'attached' });
    await page.waitForFunction(() => window.__debug.weather?.().snowDraws === 1 &&
      Object.values(window.__debug.xmasStreets?.().lights.power ?? {}).length === 4 &&
      Object.values(window.__debug.xmasStreets().lights.power).every(Boolean));
    assert.equal(await page.locator('.xmas-switch-on,.xmas-ceremony,.xmas-countdown').count(), 0);
    await screenshot(page, 'xmas-city-arrival');
    const festive = page.getByRole('button', { name: 'Festive', exact: true });
    const weather = page.locator('.city-weather-chip');
    await page.evaluate(() => window.__debug.weather('rain'));
    await page.waitForFunction(() => window.__debug.weather().snowDraws === 1);
    assert.match(await weather.textContent(), /Snow/);
    const tree = page.getByRole('button', { name: 'Christmas Tree', exact: true });
    await tree.hover();
    await visible(page, '.xmas-tree-card');
    assert.match(await page.locator('.xmas-tree-card').textContent(), /Lights lit today/);
    await screenshot(page, 'xmas-tree');
    await page.mouse.move(840, 480);
    await weather.click();
    assert.equal(await page.evaluate(() => window.__debug.weather().snowCover), 0);
    await weather.click();
    await festive.click();
    assert.equal(await festive.getAttribute('aria-pressed'), 'false');
    await tree.waitFor({ state: 'detached' });
    await page.waitForFunction(() => window.__debug.weather().rainDraws === 1);
    assert.match(await weather.textContent(), /Light rain/);
    assert.equal(await page.evaluate(() => sessionStorage.getItem('arc-xmas-off')), '1');
    await screenshot(page, 'xmas-off-rain');
    await festive.click();
    await tree.waitFor({ state: 'visible' });
    assert.deepEqual(shaderErrors, [], '冬季和常规天气着色器应正常编译');
  }, { reducedMotion: 'no-preference' });

  let xmasHead = 256;
  await test('节日季：颂歌解锁、树统计卡、礼物签与同日刷新直接进城', async page => {
    await open(page, '?place=map&season-date=2026-12-24&lang=zh');
    await settled(page, 'map');
    assert.equal(await page.locator('.xmas-switch-on,.xmas-ceremony,.xmas-countdown').count(), 0);
    await page.waitForFunction(() => typeof window.__debug.carol === 'function');
    assert.equal(await page.evaluate(() => window.__debug.carol().muted), true);
    await page.keyboard.press('Shift');
    await page.waitForFunction(() => {
      const { playing, source } = window.__debug.carol();
      return playing && source === 'recording';
    });
    const label = page.getByRole('button', { name: '圣诞树' });
    // 点名签会飞到近景；灯数卡和礼物签按钮在悬停卡里。
    await label.hover();
    await page.waitForFunction(() => /一笔 123\.45 USDC 转账/.test(document.querySelector('.xmas-tree-card')?.textContent));
    await page.getByRole('button', { name: '查看礼物签' }).click();
    const tag = page.locator('.xmas-gift-dialog .venue-detail[data-season="xmas"]');
    assert.match(await tag.textContent(), /123\.450000 USDC/);
    assert.match(await tag.textContent(), /From.*To.*手续费/);
    await page.keyboard.press('Escape');
    await page.reload();
    await settled(page, 'map');
    await label.waitFor();
    assert.equal(await page.locator('.xmas-switch-on,.xmas-ceremony,.xmas-countdown').count(), 0);
  }, {
    reducedMotion: 'no-preference',
    respond(method, params) {
      if (method === 'eth_blockNumber') return '0x' + (xmasHead += 6).toString(16);
      if (method === 'eth_getLogs' && params?.[0]?.address?.includes(USDC)) {
        const word = value => '0x' + value.toString(16).padStart(64, '0');
        const blockNumber = params[0].toBlock;
        return [{ address: USDC, topics: [TRANSFER_TOPIC, word(17), word(18)], data: word(123450000),
          logIndex: '0x0', blockNumber, transactionHash: word(BigInt(blockNumber)), removed: false }];
      }
    },
  });

  await test('节日季：钟楼降临门和十二日格任意开放', async page => {
    await open(page, '?place=map&focus=clock&season-date=2026-12-15&lang=zh');
    const calendar = page.getByRole('button', { name: '降临节日历', exact: true });
    await calendar.click();
    const dialog = page.locator('.xmas-advent');
    await dialog.waitFor();
    assert.equal(await dialog.locator('.xmas-door').count(), 24);
    const future = dialog.locator('[data-door="16"]');
    assert.ok(await future.isEnabled());
    await future.click();
    await dialog.locator('[data-door="15"]').click();
    assert.match(await dialog.locator('.xmas-door-detail').textContent(), /合约地址/);
    await dialog.locator('[data-door="1"]').click();
    assert.match(await dialog.locator('.xmas-door-detail a').getAttribute('href'), /ep01-arc-basics/);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('arc-xmas-2026')).doors), [1, 15, 16]);
    await screenshot(page, 'xmas-unlock-advent');
    await dialog.getByRole('button', { name: '关闭' }).click();
    await page.getByRole('button', { name: '十二日圣诞', exact: true }).click();
    assert.equal(await dialog.locator('[data-twelve]:enabled').count(), 12);
    await dialog.locator('[data-twelve="12"]').click();
    assert.match(await dialog.locator('.xmas-twelve-detail').innerText(), /十二位鼓手/);
    await screenshot(page, 'xmas-unlock-twelve');
    await dialog.getByRole('button', { name: '关闭' }).click();
    await page.getByRole('button', { name: '节日', exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await calendar.count(), 0);
  });

  await test('节日季：钟楼两场午夜演出随时点播', async page => {
    for (const [label, kind] of [['Watch Silent Night now','christmas'], ['Watch New Year now','new-year']]) {
      await open(page, '?place=map&focus=clock&season-date=2026-12-15T12:00:00&lang=en');
      await settled(page, 'map');
      const before = await page.evaluate(() => window.__debug.season().date.toISOString());
      await page.getByRole('button', { name: label, exact: true }).click();
      const replay = page.locator('.xmas-midnight[data-replay][data-show="'+kind+'"]');
      await replay.waitFor();
      await replay.and(page.locator('[data-stage="midnight"]')).waitFor({timeout:18000});
      assert.match(await replay.innerText(), /Replay/);
      assert.equal(await replay.locator('strong').textContent(), kind === 'christmas' ? 'Silent Night' : 'Happy New Year');
      await page.waitForFunction(() => [...document.querySelectorAll('.city-labels>*')].every(el => getComputedStyle(el).visibility === 'hidden'));
      await page.locator('.city-flying').waitFor({state:'hidden'});
      await page.waitForTimeout(kind === 'christmas' ? 750 : 1150);
      await screenshot(page, 'xmas-unlock-replay-'+kind);
      await replay.waitFor({state:'hidden', timeout:55000});
      // 跨年重播后镜头停在海面，画面里可能没有标签，只核对隐藏规则已撤下。
      await page.waitForFunction(() => !document.body.classList.contains('xmas-show') &&
        [...document.querySelectorAll('.city-labels>*:not([hidden])')].every(el => getComputedStyle(el).visibility === 'visible'));
      assert.equal(await page.evaluate(() => window.__debug.season().date.toISOString()), before);
      assert.equal(await page.locator('.xmas-plaques summary').count(),0);
    }
  }, {reducedMotion:'no-preference'});

  await test('节日季：平安夜零时倒数、星闪和已核实的圣诞第一块', async page => {
    await open(page, '?place=map&focus=clock&season-date=2026-12-24T23:59:50&lang=zh');
    await page.locator('.xmas-midnight[data-show="christmas"][data-stage="countdown"]').waitFor();
    await page.locator('.xmas-midnight[data-show="christmas"][data-stage="midnight"]').waitFor({ timeout: 20000 });
    const plaque = page.locator('.xmas-plaques summary');
    await plaque.waitFor({ timeout: 15000 });
    assert.match(await plaque.textContent(), /圣诞第一块.*#256/);
    await plaque.click();
    assert.match(await page.locator('.xmas-plaques').textContent(), /提议者/);
  }, {
    timezoneId: 'UTC', reducedMotion: 'no-preference',
    respond(method, params) {
      if (method !== 'eth_getBlockByNumber') return;
      const height = Number(params[0]);
      return { number: params[0], timestamp: '0x' + (Date.UTC(2026, 11, 25) / 1000 + height - 256).toString(16),
        miner: '0x' + '1'.repeat(40), gasUsed: '0x0', transactions: [] };
    },
  });

  await test('节日季：跨年前一分钟降球，调试跳到全球午夜接力', async page => {
    await open(page, '?place=map&focus=clock&season-date=2026-12-31T23:59:00&lang=en');
    await page.locator('.xmas-midnight[data-show="new-year"][data-stage="countdown"]').waitFor();
    assert.equal(await page.locator('.xmas-midnight strong').textContent(), 'New Year Countdown');
    await screenshot(page, 'xmas-ball-drop');
    await page.evaluate(() => window.__debug.season('2026-12-31T23:59:59.500Z'));
    await page.locator('.xmas-midnight[data-show="new-year"][data-stage="midnight"]').waitFor();
    await page.locator('.xmas-plaques summary').first().waitFor();
    assert.match(await page.locator('.xmas-plaques').textContent(), /Last block of 2026 · #255.*First block of 2027 · #256/);
    await page.evaluate(() => window.__debug.season('2026-12-31T10:00:00Z'));
    await page.locator('.xmas-midnight[data-relay="Kiritimati"]').waitFor();
    assert.match(await page.locator('.xmas-midnight').textContent(), /Kiritimati/);
    assert.equal(await page.evaluate(() => document.body.classList.contains('xmas-show')), false, '时区接力不隐藏标签');
    await page.evaluate(() => window.__debug.season('2027-01-01T05:30:00Z'));
    await page.locator('.xmas-midnight').waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Festive', exact: true }).click();
    await page.locator('.xmas-midnight').waitFor({ state: 'detached' });
  }, {
    timezoneId: 'UTC', reducedMotion: 'no-preference',
    respond(method, params) {
      if (method !== 'eth_getBlockByNumber') return;
      return { number: params[0], timestamp: '0x' + (Date.UTC(2027, 0, 1) / 1000 + Number(params[0]) - 256).toString(16),
        miner: '0x' + '1'.repeat(40), gasUsed: '0x0', transactions: [] };
    },
  });

  await test('节日季 F：平安夜追踪与圣诞清晨礼物、长袜', async page => {
    await page.addInitScript(() => {
      localStorage.setItem('arc-watch:v1:mainnet', JSON.stringify({
        addresses: [{ address: '0x' + '7'.repeat(40), note: 'Night shift' }],
      }));
    });
    await open(page, '?place=map&season-date=2026-12-24T18:30&lang=en');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.xmasDays?.().moment.tracking);
    await page.evaluate(() => {
      const event = {
        kind: 'usdc.transfer', idx: 1, block: 256, hash: '0x' + '9'.repeat(64),
        blockTime: +new Date('2026-12-24T18:29'),
        payload: { from: '0x' + '7'.repeat(40), to: '0x' + '8'.repeat(40),
          amount: 250, amountRaw: 250_000_000n, symbol: 'USDC' },
      };
      window.__debug.injectSpectacle(event);
      window.__debug.injectSpectacle(event);
    });
    await page.waitForFunction(() => window.__debug.xmasDays?.().transfers === 1);
    const tracker = page.locator('.xmas-tracker');
    assert.match(await tracker.textContent(), /1 USDC transfer.*250/);
    await screenshot(page, 'xmas-f-eve-tracker');
    await page.getByRole('button', { name: 'Sleigh tracker' }).click();
    await page.waitForFunction(() => !document.querySelector('.xmas-tracker').open);
    await page.evaluate(() => window.__debug.season('2026-12-25T08:00'));
    await page.waitForFunction(() => document.querySelector('.xmas-pile-card')?.dataset.count === '1');
    const label = page.getByRole('button', { name: 'Gifts under the tree' });
    await label.click();
    await page.locator('.xmas-pile-card').getByRole('button', { name: /250.*USDC transfer/ }).click();
    await visible(page, '.xmas-gift-dialog[open]');
    assert.match(await page.locator('.xmas-gift-dialog').textContent(), /Original transaction/);
    await screenshot(page, 'xmas-f-christmas-gift');
    await page.keyboard.press('Escape');
    await page.locator('.city-pin[data-place="clock"]').click();
    await visible(page, '.xmas-stockings');
    assert.match(await page.locator('.xmas-stockings').textContent(), /Watched-address stockings.*Christmas morning.*Night shift/);
    await screenshot(page, 'xmas-f-christmas-stockings');
  }, { timezoneId: 'UTC', reducedMotion: 'reduce' });

  let boxingReads = 0;
  await test('节日季 F：节礼日出块缓存与体育场冬季比分', async page => {
    await open(page, '?place=map&focus=council&season-date=2026-12-26T15:00&lang=en');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.xmasDays?.().blocks === 216, undefined, { timeout: 45_000 });
    await page.getByRole('button', { name: 'Thank you, night shift' }).click();
    await page.waitForFunction(() => document.querySelector('.xmas-thanks-card')?.textContent.includes('216 blocks'));
    await screenshot(page, 'xmas-f-boxing-thanks');
    const session = await page.evaluate(() => Object.keys(sessionStorage).find(key => key.startsWith('arc-xmas-boxing:')));
    assert.ok(session);
    const before = boxingReads;
    await page.evaluate(() => window.__debug.season('2026-12-25T08:00'));
    await page.evaluate(() => window.__debug.season('2026-12-26T15:00'));
    await page.waitForFunction(() => window.__debug.xmasDays?.().blocks === 216);
    assert.ok(boxingReads <= before + 2, '切换日期后复用会话块数');
    await page.getByRole('button', { name: 'Thank you, night shift' }).press('Escape');
    await page.locator('.xmas-thanks-card').waitFor({state:'hidden'});
    await page.keyboard.press('Escape');
    await page.waitForURL(url => !url.searchParams.has('focus'));
    await page.evaluate(() => window.__debug.weather('rain'));
    await enterStadium(page);
    await settled(page, 'stadium');
    await page.waitForFunction(() => window.__debug.stadiumWinter?.()?.boxing);
    await screenshot(page, 'xmas-f-stadium-boxing');
    await page.waitForFunction(() => window.__debug.state().phase === 'play');
    const address = tail => '0x' + '7'.repeat(39) + tail;
    for (let i = 0; i < 12; i++) {
      const seen = await page.evaluate(() => window.__debug.state().seen);
      const event = { from: address(i % 2 ? '1' : '3'), to: address(i % 2 ? '3' : '1'),
        amount: i + 1, hash: '0x' + 'e'.repeat(63) + 'f' };
      await page.evaluate(row => window.__debug.inject([row]), event);
      await page.waitForFunction(count => {
        const state = window.__debug.state();
        return state.seen === count + 1 && state.queue === 0 && !state.anim;
      }, seen);
    }
    await page.evaluate(row => window.__debug.inject([row]), {
      from: address('1'), to: address('3'), amount: 9e9, hash: '0x' + 'e'.repeat(63) + '0',
    });
    await page.waitForFunction(() => window.__debug.stadiumWinter?.()?.cannon && window.__debug.state().score[0] === 1);
    await screenshot(page, 'xmas-f-stadium-snow-cannon');
    await page.evaluate(() => window.__debug.endMatch());
    await page.getByText('Boxing Day score', { exact: true }).waitFor();
  }, {
    timezoneId: 'UTC', reducedMotion: 'reduce',
    respond(method, params) {
      if (method !== 'eth_getBlockByNumber') return;
      boxingReads++;
      return { number: params[0], timestamp: '0x' + (Date.UTC(2026, 11, 25) / 1000 - 7200 + Number(params[0]) * 400).toString(16),
        miner: '0x' + '1'.repeat(40), gasUsed: '0x0', transactions: [] };
    },
  });

  await test('节日季 F：元旦铜牌、十二日钟楼页与第十二夜退场', async page => {
    await page.addInitScript(() => {
      const at = Date.UTC(2027, 0, 1), proposer = '0x' + '1'.repeat(40);
      localStorage.setItem('arc-xmas-2026', JSON.stringify({
        v: 1,
        almanac: { ['mainnet:' + at]: {
          last: { height: 255, at: at - 1000, proposer, transactions: 2 },
          first: { height: 256, at, proposer, transactions: 3 },
        } },
      }));
    });
    await open(page, '?place=map&focus=clock&season-date=2027-01-01T09:00&lang=en');
    await settled(page, 'map');
    const calendar = page.getByRole('button', { name: 'Twelve Days of Christmas', exact: true });
    await page.getByText('First block of 2027 · #256', { exact: true }).waitFor();
    await page.getByText(/Block #256 opened 2027 on Arc/).waitFor();
    await screenshot(page, 'xmas-f-new-year');
    await calendar.click();
    const grid = page.locator('.xmas-twelve-grid');
    assert.equal(await grid.locator('button').count(), 12);
    assert.ok(await grid.locator('[data-twelve="9"]').isEnabled());
    assert.equal(await grid.locator('[data-twelve="8"]').isEnabled(), true);
    await screenshot(page, 'xmas-f-twelve-calendar');
    await page.locator('.xmas-advent .xmas-close').click();
    await page.evaluate(() => window.__debug.season('2027-01-05T21:00'));
    await visible(page, '.xmas-recap');
    assert.match(await page.locator('.xmas-recap').textContent(), /Twelfth Night/);
    await page.waitForFunction(() => Number(document.querySelector('.xmas-recap')?.dataset.rings) >= 1);
    await calendar.click();
    assert.ok(await grid.locator('[data-twelve="12"]').isEnabled());
    await page.locator('.xmas-advent .xmas-close').click();
    await page.keyboard.press('Escape');
    await page.waitForURL(url => !url.searchParams.has('focus'));
    await page.locator('.city-flying').waitFor({ state: 'detached' });
    await page.evaluate(() => window.__debug.xmasView([559, 136, -210], [632, 30, -386]));
    await screenshot(page, 'xmas-f-twelfth-night');
    await page.evaluate(() => window.__debug.season('2027-01-07T00:00'));
    await page.locator('.xmas-recap').waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => window.__debug.season().enabled), false);
  }, { timezoneId: 'UTC', reducedMotion: 'no-preference' });

  await test('节日季：季外和强制关闭不下载节日分块，录制直接呈现节日', async page => {
    const requested = [];
    page.on('request', request => requested.push(new URL(request.url()).pathname));
    await open(page, '?place=map&season-date=2026-08-01');
    await settled(page, 'map');
    assert.equal(await page.evaluate(() => window.__debug.season().enabled), false);
    await open(page, '?place=map&xmas=0&season-date=2026-12-24');
    await settled(page, 'map');
    assert.equal(await page.evaluate(() => window.__debug.season().enabled), false);
    assert.ok(xmasAsset);
    assert.ok(!requested.includes('/' + xmasAsset) && !requested.includes('/xmas-assets.json') && !requested.some(url => url.includes('/city-boot-xmas-')));
    await open(page, '?place=map&capture=1&xmas=1&season-date=2026-08-01');
    await settled(page, 'map');
    await visible(page, '.xmas-tree-label');
    assert.equal(await page.locator('.xmas-ceremony').count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem('arc-xmas-2026')), null);
  }, { reducedMotion: 'no-preference' });

  await test('节日季 G：全城装束有近远两档，公园挂灯雪松即时恢复', async page => {
    const shaderErrors = [];
    page.on('console', message => {
      if (/WebGLProgram: Shader Error/.test(message.text())) shaderErrors.push(message.text());
    });
    await open(page, '?place=map&season-date=2026-12-15T18:00:00&lang=en');
    await page.waitForFunction(() => document.getElementById('city-boot').dataset.phase === 'ready');
    const overview = await page.evaluate(() => window.__debug.xmasDress());
    assert.equal(overview.venues, 24);
    assert.ok(overview.buildings >= 100 && overview.poles >= 50);
    assert.ok(overview.parkPines > 0 && overview.snowTrees > overview.parkPines);
    assert.ok(overview.ships > 0 && overview.arches > 0 && overview.sleighs > 0 && overview.snowmen > 0);
    assert.ok(overview.lod.points > 0);
    await screenshot(page, 'xmas-dressed-overview');
    const close = async (position, target, name) => {
      await page.evaluate(({ position, target }) => window.__debug.xmasView(position, target), { position, target });
      await page.waitForFunction(() => window.__debug.xmasDress().lod.mesh > 0);
      await screenshot(page, name);
    };
    await close([522, 41, -235], [563, 11, -360], 'xmas-dressed-park');
    await close([981, 37, 199], [907, 7, 91], 'xmas-dressed-market-gate');
    await close([120, 82, 155], [0, 12, 0], 'xmas-dressed-stadium');
    await close([1220, 140, -1347], [1280, 15, -1140], 'xmas-dressed-lighthouse');
    const festive = page.getByRole('button', { name: 'Festive', exact: true });
    await festive.click();
    assert.equal(await page.evaluate(() => typeof window.__debug.xmasDress), 'undefined');
    await festive.click();
    await page.waitForFunction(() => window.__debug.xmasDress?.().venues === 24);
    assert.deepEqual(shaderErrors, [], '近景与远景灯饰程序均应正常编译');
  }, { reducedMotion: 'no-preference' });

  const xmasInteriorMint = mintMock();
  await test('节日季 H：造币厂按需装载、真实销毁添柴与即时退场', async (page, chunks) => {
    const manifest = JSON.parse(readFileSync(root + 'dist/.vite/manifest.json'));
    const chunk = '/' + manifest['src/season/xmas/venues/mint.js'].file;
    await open(page, '?place=mint&xmas=0&lang=en');
    await settled(page, 'mint');
    assert.ok(!chunks.has(chunk));
    await open(page, '?place=map&season-date=2026-12-15T12:00:00&lang=en');
    await settled(page, 'map');
    await visible(page, '#city-house-entry');
    assert.ok(!chunks.has(chunk));
    await enterMarket(page, 'mint');
    await page.waitForFunction(() => window.__debug.xmasInterior?.().visible);
    assert.ok(chunks.has(chunk));
    xmasInteriorMint.add(await page.evaluate(() => Date.now()), [['Burn', 'USDC', 125_000]]);
    await page.waitForFunction(() => window.__debug.xmasInterior?.().shape === 'log');
    await screenshot(page, 'xmas-h-mint-yule-log');
    xmasInteriorMint.add(await page.evaluate(() => Date.now()), [['Mint', 'USDC', 125_000]]);
    await page.waitForFunction(() => window.__debug.xmasInterior?.().coins === 12);
    await page.evaluate(() => window.__debug.season('2027-01-07T00:00:01'));
    await page.waitForFunction(() => !window.__debug.xmasInterior);
    assert.equal(await page.locator('.venue-shell[data-venue="mint"]:visible').count(), 1);
  }, { respond: xmasInteriorMint.respond, reducedMotion: 'reduce' });

  await xmasEntryScenarios({ test, open, settled, screenshot, escape });
  await houseScenarios({ test, open, settled, visible, screenshot, escape, place });

  await test('节日季 H：放映厅门头、降临专栏和壁炉返回', async (page, chunks) => {
    const manifest = JSON.parse(readFileSync(root + 'dist/.vite/manifest.json'));
    const marquee = '/' + manifest['src/venue/cinema/holiday-marquee.js'].file;
    const dressing = '/' + manifest['src/season/xmas/venues/cinema.js'].file;
    const signLoaded = page.waitForResponse(response => response.url().endsWith(marquee));
    await open(page, '?place=map&capture&season-date=2026-12-11T12:00:00&lang=en');
    await signLoaded;
    await focusVenue(page, 'cinema');
    await visible(page, '.city-panel .city-primary');
    await page.locator('.city-flying').waitFor({ state: 'hidden' });
    await screenshot(page, 'xmas-h-cinema-marquee');
    assert.ok(!chunks.has(dressing));
    await open(page, '?place=cinema&season-date=2026-12-15T12:00:00&lang=en');
    await settled(page, 'cinema');
    const program = page.locator('.cinema-advent');
    await program.waitFor();
    assert.equal(await program.getByRole('heading', { name: 'Advent Screenings' }).count(), 1);
    assert.equal(await program.locator('[data-day]').count(), 24);
    assert.equal(await program.locator('[data-day="16"] button').count(), 1);
    assert.match(await program.locator('[data-day="16"]').textContent(), /Dec 16/);
    assert.equal(await program.locator('[data-day="7"] button').count(), 1);
    await page.waitForFunction(() => window.__debug.xmasInterior?.().visible);
    await screenshot(page, 'xmas-unlock-cinema');
    const yule = program.getByRole('button', { name: 'Yule Log Channel' });
    await yule.evaluate(button => button.addEventListener('click', () => {
      window.__cityE2E.cinemaLoadingAtClick = document.querySelector('[data-house-loading]')?.open;
    }, { once: true }));
    await yule.click();
    assert.equal(await page.evaluate(() => window.__cityE2E.cinemaLoadingAtClick), true,
      '放映厅入口先显示加载画面，再准备城市窗景');
    await settled(page, 'xmas-house');
    await visible(page, '.house-ui[data-station="6"]');
    await escape(page);
    await settled(page, 'cinema');
    await page.evaluate(() => window.__debug.season('2027-01-07T00:00:01'));
    await program.waitFor({ state: 'detached' });
  }, { reducedMotion: 'reduce', cinema: { mediaBase: '/cinema-fixture' } });

  await test('节日季 H：独立游戏跨季末卸下节日皮肤', async page => {
    await page.clock.setSystemTime(new Date('2026-12-26T12:00:00Z'));
    await open(page, 'play.html?play=chain-beat&lang=en');
    await visible(page, 'dialog.minigame[data-xmas-game="chain-beat"]');
    await page.getByText('Jingle Beat', { exact: true }).waitFor();
    await page.clock.setSystemTime(new Date('2027-01-07T12:00:00Z'));
    await page.locator('dialog.minigame[data-xmas-game]').waitFor({ state: 'detached' });
    assert.equal(await page.locator('dialog.minigame[open]').count(), 1);
  }, { reducedMotion: 'reduce', timezoneId: 'UTC' });

  const xmasMarketRpc = marketMock();
  await test('节日季 E：木屋市集以真实成交调速，进场才加载室内陈设', async (page, chunks) => {
    const marketChunk = JSON.parse(readFileSync(root + 'dist/.vite/manifest.json'))
      ['src/venue/bazaar/season-dressing.js'].file;
    await open(page, '?place=bazaar&xmas=0&lang=en');
    await settled(page, 'bazaar');
    assert.ok(![...chunks].includes('/' + marketChunk));
    await open(page, '?place=map&capture=1&season-date=2026-12-24T12:00:00&lang=en');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.xmasMarketParkSky?.().market.spill === 6);
    assert.ok(![...chunks].includes('/' + marketChunk));
    const wall = await page.evaluate(() => Date.now());
    const trades = Array.from({ length: 12 }, (_, i) => swapLog(257, i, wall, { pool: '0x' + (170 + i % 7).toString(16).padStart(64, '0') }));
    await page.evaluate(logs => {
      window.__debug.injectSpectacle({ place: 'bazaar', sample: { sampled: true, count: logs.length, delta: logs.length,
        to: 257, blocks: 20, at: Date.now() }, logs, matched: logs });
      window.__debug.xmasView([812, 107, 155], [904, 5, 59]);
    }, trades);
    await page.waitForFunction(() => {
      const { market } = window.__debug.xmasMarketParkSky();
      return market.stalls === 7 && market.count === 12 && market.spill === 8 && market.angle > .1;
    });
    await screenshot(page, 'xmas-market-exterior');
    await enterMarket(page, 'bazaar');
    await page.waitForFunction(() => window.__debug.venue('bazaar').season?.stalls === 0 &&
      window.__debug.venue('bazaar').liveQuery.rounds >= 1);
    assert.ok([...chunks].includes('/' + marketChunk));
    xmasMarketRpc.swaps(await page.evaluate(() => Date.now()));
    await page.waitForFunction(() => {
      const state = window.__debug.venue('bazaar');
      return state.season?.stalls >= 16 && state.season.embers > 0 && state.season.steam > 0;
    }, null, { timeout: 45_000 });
    const inside = await page.evaluate(() => window.__debug.venue('bazaar'));
    assert.equal(inside.lanterns, 0);
    assert.ok(inside.season.hangingLights > 300);
    await screenshot(page, 'xmas-market-interior');
    await marketRows(page, 'bazaar').filter({ hasText: 'Buy WETH' }).first().click();
    assert.match(await page.locator('[data-venue="bazaar"] .venue-detail').innerText(), /WETH \/ USDC/);
    await page.evaluate(() => window.__debug.season('2026-11-01'));
    assert.equal(await page.evaluate(() => window.__debug.venue('bazaar').season), undefined);
    assert.equal(await page.evaluate(() => window.__debug.venue('bazaar').stalls), 16);
    assert.ok(await page.evaluate(() => window.__debug.venue('bazaar').lanterns > 0));
  }, { respond: (method, params) => xmasMarketRpc.respond(method, params) });

  await test('节日季 E：市集铜管和冰场钢片琴随镜头及音乐开关切换', async page => {
    await open(page, '?place=map&capture=1&season-date=2026-12-22&lang=en');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.xmasMarketParkSky);
    await page.evaluate(() => window.__debug.xmasView([900, 70, 180], [900, 5, 60]));
    await page.locator('#soundBtn').click();
    await page.waitForFunction(() => window.__debug.carol()?.spatial === 'Leise rieselt der Schnee');
    assert.ok((await page.evaluate(() => window.__debug.carol().voices)) <= 24);
    await page.evaluate(() => window.__debug.xmasView([555, 80, -304], [562, 4, -388]));
    await page.waitForFunction(() => {
      const carol = window.__debug.carol();
      return carol?.spatial === 'Dance of the Sugar Plum Fairy' && carol.source === 'recording' && carol.playing;
    });
    const track = await page.evaluate(() => window.__debug.carol().track);
    await page.locator('#musicBtn').click();
    assert.deepEqual(await page.evaluate(() => {
      const { muted, spatial, voices, source, playing, track } = window.__debug.carol();
      return { muted, spatial, voices, source, playing, track };
    }), { muted: true, spatial: null, voices: 0, source: 'recording', playing: false, track });
    await page.locator('#musicBtn').click();
    await page.waitForFunction(track => {
      const carol = window.__debug.carol();
      return carol.source === 'recording' && carol.playing && carol.track === track;
    }, track);
  });

  await test('节日季 E：公园滑冰者、区块冰痕与跨日恢复雪人', async page => {
    await open(page, '?place=map&capture=1&season-date=2026-12-22&lang=en');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.xmasMarketParkSky?.().park.blockDigits);
    await page.evaluate(() => {
      const wallet = n => '0x' + n.toString(16).padStart(40, '0');
      const raw = Array.from({ length: 1500 }, (_, i) => ({
        kind: 'usdc.transfer', id: 'xmas-park-' + i, idx: i, block: 256,
        hash: '0x' + (9800 + i).toString(16).padStart(64, '0'),
        payload: { from: wallet(i % 25 + 1), to: wallet(i % 25 + 101), amount: 1, amountRaw: 1_000_000n, symbol: 'USDC' },
      }));
      window.__debug.injectSpectacle({ raw, compound: [] });
      window.__debug.xmasView([484, 101, -240], [585, 4, -378]);
    });
    await page.waitForFunction(() => {
      const { park } = window.__debug.xmasMarketParkSky();
      return park.skaters === 40 && park.spinning === 40 && park.transfersSeen === 1500 && park.snowmen === 1;
    });
    const digits = await page.evaluate(() => window.__debug.xmasMarketParkSky().park.blockDigits);
    assert.match(digits, /^\d{4}$/);
    await page.waitForFunction(() => window.__debug.xmasMarketParkSky().park.shownSnowmen === 1);
    await screenshot(page, 'xmas-park-rink');
    await page.evaluate(() => window.__debug.xmasView([581, 16, -312], [578, 2, -333]));
    await screenshot(page, 'xmas-park-snowman');
    await open(page, '?place=map&capture=1&season-date=2026-12-23&lang=en');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.xmasMarketParkSky?.().park.shownSnowmen === 1);
    const festive = page.getByRole('button', { name: 'Festive', exact: true });
    await festive.click();
    assert.equal(await page.evaluate(() => typeof window.__debug.xmasMarketParkSky), 'undefined');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('arc-xmas-2026')));
    assert.deepEqual(saved.snowmen, [{ n: 1500, day: '2026-12-22' }]);
  });

  await test('节日季 E：港口增减彩船、纪录极光、换星流星与主显节金星', async page => {
    const dock = JSON.parse(readFileSync(root + 'tests/fixtures/dock/logs.json', 'utf8'));
    await open(page, '?place=map&capture=1&season-date=2026-12-22&lang=en');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.xmasMarketParkSky?.().harbor.mastStrings === 2);
    await page.evaluate(logs => {
      window.__debug.injectSpectacle({ place: 'dock', sample: { sampled: true, count: logs.length, delta: logs.length,
        blocks: 20, at: Date.now() }, logs, matched: logs });
      window.__debug.xmasView([1140, 268, -1236], [816, 4, -1044]);
    }, [dock[2], dock[1]]);
    await page.waitForFunction(() => window.__debug.xmasMarketParkSky().harbor.boats.length === 2);
    await screenshot(page, 'xmas-harbor-parade');
    await page.evaluate(log => {
      window.__debug.injectSpectacle({ place: 'dock', sample: { sampled: true, count: 1, delta: 1,
        blocks: 20, at: Date.now() }, logs: [log], matched: [log] });
      window.__debug.xmasView([840, 640, 1760], [120, 58, -620]);
      window.__debug.injectSpectacle({ kind: 'record.volume', payload: { amount: 6_430_000 } });
    }, dock[4]);
    await page.waitForFunction(() => {
      const { sky, harbor } = window.__debug.xmasMarketParkSky();
      return sky.aurora?.amount === 6_430_000 && harbor.boats.length === 1 && harbor.departing.length === 1;
    });
    await page.locator('[data-season-sky="aurora"]').waitFor({ state: 'visible' });
    await page.waitForFunction(() => window.__debug.xmasMarketParkSky().sky.aurora.remainingMs < 37_500);
    await screenshot(page, 'xmas-aurora');
    const transfer = amount => page.evaluate(amount => {
      const wallet = byte => '0x' + byte.repeat(20);
      window.__debug.injectSpectacle({ kind: 'usdc.transfer', id: 'xmas-star-' + amount, idx: 1, block: 256,
        hash: '0x' + amount.toString(16).padStart(64, '0'),
        payload: { from: wallet('ae'), to: wallet('bc'), amount, amountRaw: BigInt(amount * 1e6), symbol: 'USDC' } });
    }, amount);
    await transfer(120_000);
    const tree = page.getByRole('button', { name: 'Christmas Tree', exact: true });
    await tree.focus();
    await page.locator('.xmas-tree-card').getByText(/120,000/).waitFor();
    await tree.blur();
    await transfer(250_000);
    await page.waitForFunction(() => window.__debug.xmasMarketParkSky().sky.meteor?.amount === 120_000);
    await page.waitForFunction(() => window.__debug.xmasMarketParkSky().sky.meteor?.point[1] > 122);
    await screenshot(page, 'xmas-meteor');
    await page.evaluate(() => {
      window.__debug.season('2027-01-06T12:00:00');
      window.__debug.xmasView([-918, 230, -160], [-1150, 120, -478]);
    });
    await page.waitForFunction(() => window.__debug.xmasMarketParkSky().sky.epiphany?.phase === 'arrived');
    await page.locator('[data-season-sky="epiphany"]').waitFor({ state: 'visible' });
    await screenshot(page, 'xmas-three-kings-star');
    await page.getByRole('button', { name: 'Festive', exact: true }).click();
    assert.equal(await page.locator('[data-season-sky]').count(), 0);
  });

  await test('节日季 C：四区直接通电，灯光隧道响应原始转账', async page => {
    const shaderErrors = [];
    page.on('console', message => {
      if (/WebGLProgram: Shader Error/.test(message.text())) shaderErrors.push(message.text());
    });
    await open(page, '?place=map&capture=1&season-date=2026-12-15&lang=en');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.xmasStreets?.().lights.gates === 40);
    const initial = await page.evaluate(() => window.__debug.xmasStreets());
    assert.deepEqual(initial.lights.power, { finance: true, harbor: true, market: true, civic: true });
    assert.ok(Object.values(initial.lights.lod).includes('points'));
    assert.equal(initial.sleigh.flying.length, 0);
    const from = Object.keys(REGISTRY.mainnet.contracts).find(address => REGISTRY.mainnet.contracts[address].role === 'fx');
    const to = Object.keys(BRIDGE.contracts).find(address => BRIDGE.contracts[address].role === 'cctp');
    await page.evaluate(({ from, to }) => {
      window.__debug.injectSpectacle({ kind: 'usdc.transfer', id: 'xmas-tunnel', hash: '0x' + '90'.repeat(32), idx: 2,
        block: 256, payload: { from, to, amount: 500, amountRaw: 500_000_000n, symbol: 'USDC' } });
    }, { from, to });
    await page.waitForFunction(() => {
      const { lights, sleigh } = window.__debug.xmasStreets();
      return lights.transfers === 1 && lights.directions.finance?.some(Boolean) && sleigh.flying.length === 0;
    });
    await page.evaluate(() => window.__debug.season('2026-12-20T00:00:00'));
    assert.equal(await page.locator('.xmas-fuse-label').count(), 0);
    await screenshot(page, 'xmas-light-tunnel');
    await page.locator('.city-pin[data-place=stadium]').click();
    await page.waitForFunction(() => window.__debug.xmasStreets().lights.tunnelLod === 'mesh');
    assert.ok(Object.values(await page.evaluate(() => window.__debug.xmasStreets().lights.lod)).includes('mesh'));
    await page.getByRole('button', { name: 'Festive', exact: true }).click();
    assert.equal(await page.evaluate(() => typeof window.__debug.xmasStreets), 'undefined');
    assert.equal(await page.locator('.xmas-fuse-label,.xmas-sleigh-overlay').count(), 0);
    assert.deepEqual(shaderErrors, [], '街道灯饰和隧道着色器应正常编译');
  });

  await test('节日季 C：金档雪橇、连续追踪与落地礼物打开同一笔交易', async page => {
    await open(page, '?place=map&capture=1&season-date=2026-12-24T18:00:00&lang=en');
    await settled(page, 'map');
    await page.waitForFunction(() => typeof window.__debug.xmasStreets === 'function');
    assert.deepEqual(await page.evaluate(() => window.__debug.xmasStreets().sleigh.events), []);
    const hash = '0x' + 'a9'.repeat(32), from = whaleAddress(0xa801);
    const to = Object.keys(REGISTRY.mainnet.contracts).find(address => REGISTRY.mainnet.contracts[address].role === 'fx');
    await page.evaluate(({ hash, from, to }) => window.__debug.injectSpectacle({
      kind: 'whale', id: hash + ':7:whale', hash, idx: 7, block: 256,
      payload: { from, to, amount: 10_010_025.123456, amountRaw: 10_010_025_123_456n,
        amountUsd: 10_010_025.123456, tier: 'gold', symbol: 'USDC' },
    }), { hash, from, to });
    await page.waitForFunction(() => {
      const { sleigh, beam } = window.__debug.xmasStreets();
      return sleigh.flying[0]?.deer === 8 && beam.type === 'sleigh' && beam.tier === 'gold';
    });
    const flight = await page.evaluate(() => window.__debug.xmasStreets().sleigh.flying[0]);
    assert.equal(flight.origin, 'sea');
    assert.equal(flight.landing, 'fx');
    await page.waitForTimeout(1200);
    await screenshot(page, 'xmas-sleigh');
    const fly = page.locator('.xmas-sleigh-label[data-sleigh=flying]');
    await fly.dispatchEvent('click');
    const detail = page.locator('.xmas-sleigh-detail');
    await visible(page, '.xmas-sleigh-detail');
    assert.match(await detail.innerText(), /Original transaction[\s\S]*10,010,025\.123456 USDC/);
    assert.ok(await detail.locator('a[href$="' + hash + '"]').count());
    await detail.locator('.venue-detail-close').click();
    const gift = page.locator('.xmas-sleigh-label[data-sleigh=landed]');
    await gift.click({ timeout: 12000 });
    assert.ok(await detail.locator('a[href$="' + hash + '"]').count());
    assert.deepEqual(await page.evaluate(() => window.__debug.xmasStreets().sleigh.events), [
      { type: 'launch', amount: 10_010_025.123456 }, { type: 'land', amount: 10_010_025.123456 },
    ]);
    await page.getByRole('button', { name: 'Festive', exact: true }).click();
    assert.equal(await detail.count(), 0);
  });

  await test('宣传录制模式隐藏提示、保留互动且隔离普通访问', async page => {
    await open(page, '?capture=1&lang=en');
    await settled(page, 'map');
    await visible(page, '.city-brand');
    await visible(page, '.city-pulse');
    await visible(page, '.city-broadcast');
    for (const selector of ['.city-controls-hint', '.city-guide-entry', '#city-guide', '.city-ambient-hint']) {
      assert.equal(await page.locator(selector).isVisible(), false, selector);
    }
    await page.clock.install();
    const pin = page.locator('.city-pin[data-place=stadium]');
    const box = await pin.boundingBox();
    assert.ok(box, '体育场标签可见');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await visible(page, '.city-panel');
    const ring = page.locator('.promo-click-ring');
    assert.equal(await ring.count(), 1);
    const point = await ring.evaluate(el => [parseFloat(el.style.left), parseFloat(el.style.top)]);
    assert.ok(Math.abs(point[0] - box.x - box.width / 2) < 2);
    assert.ok(Math.abs(point[1] - box.y - box.height / 2) < 2);
    await page.clock.fastForward(450);
    await ring.waitFor({ state: 'detached' });

    await escape(page);
    await page.locator('.city-roam-entry').click();
    await visible(page, '.roam-hud');
    for (const selector of ['.roam-keys', '.roam-credit']) {
      assert.equal(await page.locator(selector).isVisible(), false, selector);
    }
    const parked = await page.evaluate(() => window.__debug.promoRoam());
    assert.equal(parked.cameraPreset, 'default');
    assert.equal(await page.evaluate(() => window.__debug.promoCamera('low')), true);
    await page.waitForFunction(y => window.__debug.promoRoam().camera[1] < y - .3, parked.camera[1]);
    assert.deepEqual(await page.evaluate(() => window.__debug.promoRoam().point), parked.point);
    assert.equal(await page.evaluate(() => window.__debug.promoCamera('不支持')), false);
    assert.equal(await page.evaluate(() => window.__debug.promoCamera('default')), true);
    await escape(page);
    assert.equal(await page.evaluate(() => typeof window.__debug.promoCamera), 'undefined');
    assert.equal(await page.evaluate(() => typeof window.__debug.promoRoam), 'undefined');
    await page.locator('.city-pin[data-place=mint]').click();
    await page.locator('.city-panel .city-primary').click();
    await settled(page, 'mint');
    await visible(page, '.venue-hud');
    assert.equal(await page.locator('.venue-ambient-hint').count(), 0);
    assert.deepEqual(await page.evaluate(() => [
      localStorage.getItem('arc-city-guide-seen'), localStorage.getItem('arc-city-ambient-seen'),
      localStorage.getItem('arc-venue-ambient-hint'),
    ]), [null, null, null]);
    await escape(page);
    await settled(page, 'map');
    assert.equal(new URL(page.url()).searchParams.get('capture'), '1');
    await open(page, '?place=stadium&capture=1&lang=en');
    await settled(page, 'stadium');
    assert.equal(await page.evaluate(() => typeof window.__debug.promoStadiumPoint), 'function');
    const expected = '0x' + 'a'.repeat(64);
    await page.evaluate(hash => window.__debug.inject([{
      from: '0x' + '7'.repeat(39) + '1', to: '0x' + '7'.repeat(39) + '3', amount: 25, hash,
    }]), expected);
    await visible(page, '.promo-stadium-marker');
    const ballPoint = await page.evaluate(() => window.__debug.promoStadiumPoint());
    assert.equal(ballPoint?.hash, expected);
    await page.mouse.click(ballPoint.x, ballPoint.y);
    await visible(page, '#card a[href*="' + expected + '"]');
    const recorded = await page.evaluate(hash => window.__debug.promoTransaction(hash), expected);
    assert.equal(recorded.amount, 25);
    assert.equal(recorded.symbol, 'USDC');
    assert.ok(Number.isFinite(Date.parse(recorded.observedAt)));
    await open(page, '?place=map&lang=en');
    await visible(page, '#city-guide');
    assert.equal(await page.locator('html[data-promo-capture]').count(), 0);
    assert.equal(await page.evaluate(() => typeof window.__debug.promoStadiumPoint), 'undefined');
    assert.equal(await page.evaluate(() => typeof window.__debug.promoCamera), 'undefined');
    await page.mouse.click(950, 100);
    assert.equal(await ring.count(), 0);
  }, { skipCityHints: false, reducedMotion: 'reduce' });
  for (const [id, people, cars, calls, triangles] of [
    ['mint', 5, 0, 280, 300_000], ['bridge', 1, 6, 280, 300_000], ['fx', 9, 0, 280, 300_000],
    ['vending', 4, 0, 220, 250_000], ['lighthouse', 1, 0, 300, 350_000], ['vault', 4, 0, 250, 250_000],
    ['bazaar', 16, 0, 280, 300_000], ['keys', 2, 0, 220, 200_000], ['gold', 3, 0, 220, 200_000],
    ['apartments', 5, 3, 200, 200_000],
  ]) await test('环境活动 ' + id, page => verifyAmbient(page, id, people, cars, calls, triangles));
  await test('场所静止画面巡检', verifyQuietVenues, {
    respondNews: () => ({ items: [], next_cursor: null }),
    respond: (method, params) => method === 'eth_getBlockByNumber' ? {
      number: params[0], timestamp: mock.eth_getBlockByNumber.timestamp, transactions: [],
    } : undefined,
  });
  await test('场所固定设施：默认机位的提示、说明和页签', verifyFixedFacilities, {
    respond: (method, params) => method === 'eth_getBlockByNumber' ? {
      number: params[0], timestamp: mock.eth_getBlockByNumber.timestamp, transactions: [],
    } : undefined,
  });
  const recentNow = 1_800_000_600_000;
  const recentCoverage = { fromBlock: 583, toBlock: 1002, fromMs: recentNow - 210_000, toMs: recentNow, minutes: 3.5 };
  const recentBase = { version: 1, net: 'mainnet', generatedAt: recentNow };
  const recentShots = process.env.CITY_RECENT_SHOTS;
  let mapRequests = 0;
  await test('近期快照地图介绍卡不显示快照读数', async page => {
    await open(page, '?place=map&focus=post&lang=zh');
    const panel = page.locator('.city-panel');
    await panel.getByRole('heading', { name: '邮局', exact: true }).waitFor();
    assert.equal(await panel.locator('.city-metric').count(), 0);
    assert.equal(mapRequests, 0);
    if (recentShots) await page.screenshot({ path: recentShots + '/map.png', animations: 'disabled' });
  }, { reducedMotion: 'reduce', respondRecent: params => {
    if (params.has('map')) {
      mapRequests++;
      return { ...recentBase, scope: 'map', venues: { post: { ...recentCoverage, count: 7 } } };
    }
  } });

  let retryMapRequests = 0;
  await test('近期快照地图停留超过 20 秒仍不请求地图快照', async page => {
    await page.clock.install({ time: recentNow });
    await open(page, '?place=map&focus=post&lang=zh');
    const panel = page.locator('.city-panel');
    await panel.getByRole('heading', { name: '邮局', exact: true }).waitFor();
    await page.clock.fastForward(23_000);
    assert.equal(await panel.locator('.city-metric').count(), 0);
    assert.equal(retryMapRequests, 0);
  }, { reducedMotion: 'reduce', respondRecent(params) {
    if (params.has('map')) retryMapRequests++;
  } });

  let combinedRequests = 0, singleRequests = 0;
  const prefetchedMint = extendedRecentFixtures(recentCoverage.toBlock, recentNow).find(item => item.id === 'mint');
  await test('合并快照在城市预取，造币厂进场复用，隐藏标签页跳过刷新', async page => {
    await page.clock.install({ time: recentNow });
    await Promise.all([
      page.waitForResponse(response => response.url().endsWith('/api/recent?venue=all') && response.ok()),
      open(page, '?place=map&focus=mint&lang=zh'),
    ]);
    await settled(page, 'map');
    assert.equal(combinedRequests, 1);
    await mintEntry(page);
    await settled(page, 'mint');
    await page.waitForFunction(() => window.__debug?.venue?.('mint')?.backfill?.snapshot);
    assert.equal(singleRequests, 0);
    await escape(page);
    await settled(page, 'map');
    await page.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, value: true }));
    await page.clock.fastForward(150_001);
    assert.equal(combinedRequests, 1);
    await page.evaluate(() => { delete document.hidden; });
    const refresh = page.waitForRequest(request => request.url().endsWith('/api/recent?venue=all'));
    await page.clock.fastForward(150_001);
    await refresh;
  }, {
    reducedMotion: 'reduce',
    respondRecent(params) {
      if (params.get('venue') === 'mint') singleRequests++;
      if (params.get('venue') !== 'all') return;
      combinedRequests++;
      return { ...recentBase, scope: 'all', venues: {
        mint: { ...recentBase, scope: 'mint', coverage: recentCoverage, events: prefetchedMint.events },
      } };
    },
    respond(method) {
      if (method === 'eth_blockNumber') return exchangeHex(recentCoverage.toBlock);
    },
  });

  const recentLog = (block, index) => postIn(block, recentNow, index);
  let recentHead = 1004, venueRequests = 0;
  const ranges = [];
  const gap = recentLog(1003);
  const live = recentLog(1005);
  const isPostLog = (method, params) => method === 'eth_getLogs'
    && JSON.stringify([params[0].address].flat()) === JSON.stringify(POST_FILTER.address);
  await test('近期快照邮局静默回放并接续实时且不重复', async page => {
    await page.clock.install({ time: recentNow });
    await open(page, '?place=post&lang=zh');
    await page.waitForFunction(() => window.__debug?.venue?.('post')?.backfill?.snapshot, null, { timeout: 8000 });
    if (recentShots) {
      await visible(page, '[data-venue=post] .venue-feed-row');
      await page.screenshot({ path: recentShots + '/post-first-frame.png', animations: 'disabled' });
    }
    const post = () => page.evaluate(() => window.__debug.venue('post'));
    await page.waitForFunction(() => window.__debug?.venue?.('post')?.liveQuery?.cursor === 1004);
    assert.deepEqual(ranges, [[1003, 1004]]);
    const caughtUp = await post();
    assert.equal(caughtUp.score.in, 2);
    assert.ok(!caughtUp.letter);
    assert.equal(caughtUp.cameraFollow, null);
    recentHead = 1006;
    await page.waitForFunction(() => window.__debug?.venue?.('post')?.liveQuery?.cursor === 1006, null, { timeout: 20_000 });
    assert.deepEqual(ranges, [[1003, 1004], [1005, 1006]]);
    assert.equal((await post()).score.in, 3);
    assert.equal(venueRequests, 1);
  }, { reducedMotion: 'reduce', respondRecent: params => {
    if (params.get('venue') === 'all') return;
    assert.equal(params.get('venue'), 'post');
    venueRequests++;
    const event = parsePost(recentLog(1002));
    return { ...recentBase, scope: 'post', coverage: recentCoverage, events: [
      JSON.parse(JSON.stringify(event, (_key, value) => typeof value === 'bigint' ? value.toString() : value)),
    ] };
  }, respond(method, params) {
    if (method === 'eth_blockNumber') return exchangeHex(recentHead);
    if (!isPostLog(method, params)) return;
    const from = Number(params[0].fromBlock), to = Number(params[0].toBlock);
    ranges.push([from, to]);
    return from === 1003 ? [gap, gap] : [live, live].filter(log => Number(log.blockNumber) >= from && Number(log.blockNumber) <= to);
  } });

  let stalePostRequests = 0;
  const stalePostRanges = [];
  const stalePostTime = recentNow - 180_000;
  const firstLetter = parsePost(postIn(1002, stalePostTime));
  const updatedLetter = parsePost(postIn(1998, recentNow - 1000));
  await test('旧快照邮局先显示，复取合入新事件后只补最后两块', async page => {
    await page.clock.install({ time: recentNow });
    await open(page, '?place=post&lang=zh');
    await page.waitForFunction(() => window.__debug?.venue?.('post')?.backfill?.snapshot?.toBlock === 1002);
    const post = () => page.evaluate(() => window.__debug.venue('post'));
    assert.equal((await post()).score.in, 1);
    assert.equal(stalePostRequests, 1);
    assert.deepEqual(stalePostRanges, []);
    await page.clock.fastForward(5001);
    await page.waitForFunction(() => window.__debug?.venue?.('post')?.liveQuery?.cursor === 2000);
    assert.equal((await post()).backfill.snapshot.toBlock, 1998);
    assert.equal((await post()).score.in, 2);
    assert.deepEqual(stalePostRanges, [[1999, 2000]]);
    assert.equal(stalePostRequests, 2);
  }, {
    reducedMotion: 'reduce',
    respondRecent(params) {
      if (params.get('venue') !== 'post') return;
      const first = ++stalePostRequests === 1;
      const coverage = first ? { fromBlock: 900, toBlock: 1002, fromMs: stalePostTime - 60_000, toMs: stalePostTime, minutes: 1 }
        : { fromBlock: 1002, toBlock: 1998, fromMs: stalePostTime, toMs: recentNow, minutes: 3 };
      return { ...recentBase, scope: 'post', coverage, generatedAt: first ? stalePostTime : recentNow,
        events: JSON.parse(JSON.stringify(first ? [firstLetter] : [firstLetter, updatedLetter],
          (_key, value) => typeof value === 'bigint' ? value.toString() : value)) };
    },
    respond(method, params) {
      if (method === 'eth_blockNumber') return exchangeHex(2000);
      if (!isPostLog(method, params)) return;
      stalePostRanges.push([Number(params[0].fromBlock), Number(params[0].toBlock)]);
      return [];
    },
  });

  for (const { id, title, stat, events } of extendedRecentFixtures(recentCoverage.toBlock, recentNow)) {
    let hits = 0;
    await test('近期快照命中：' + title, async page => {
      const expected = id === 'mint' ? 2 : 1;
      assert.equal(events.length, expected, id);
      await page.clock.install({ time: recentNow });
      // 冷启动包含场景和分块加载，先等快照响应，再检查回放结果。
      await Promise.all([
        page.waitForResponse(response => {
          const url = new URL(response.url());
          return url.pathname === '/api/recent' && url.searchParams.get('venue') === id && response.ok();
        }),
        open(page, '?place=' + id + '&lang=zh'),
      ]);
      await page.waitForFunction(({ id, stat, expected }) => {
        const venue = window.__debug?.venue?.(id);
        return venue?.backfill?.snapshot && stat.reduce((value, key) => value?.[key], venue) === expected;
      }, { id, stat, expected }, { timeout: 8000 });
      assert.equal(hits, 1);
    }, {
      reducedMotion: 'reduce',
      respondRecent(params) {
        if (params.get('venue') !== id) return;
        hits++;
        return { ...recentBase, scope: id, coverage: recentCoverage, events };
      },
      respond(method) {
        if (method === 'eth_blockNumber') return exchangeHex(recentCoverage.toBlock);
      },
    });
  }

  let delayedRequests = 0, fallbackReads = 0;
  await test('近期快照超时回退邮局原回填', async page => {
    await page.clock.install({ time: recentNow });
    await open(page, '?place=post&lang=zh');
    await page.waitForFunction(() => window.__debug?.venue?.('post')?.backfill?.status === 'ready', null, { timeout: 10_000 });
    const post = await page.evaluate(() => window.__debug.venue('post'));
    assert.equal(post.backfill.snapshot, undefined);
    assert.equal(post.score.in, 1);
    assert.equal(delayedRequests, 1);
    assert.ok(fallbackReads > 0);
  }, { reducedMotion: 'reduce', async respondRecent(params) {
    if (params.get('venue') !== 'post') return;
    delayedRequests++;
    await new Promise(resolve => setTimeout(resolve, 2300));
    return { ...recentBase, scope: 'post', coverage: recentCoverage, events: [] };
  }, respond(method, params) {
    if (method === 'eth_blockNumber') return exchangeHex(1004);
    if (!isPostLog(method, params)) return;
    fallbackReads++;
    return Number(params[0].fromBlock) <= 1002 && Number(params[0].toBlock) >= 1002 ? [recentLog(1002)] : [];
  } });

  const postSceneRpc = postMock({ empty: true });
  await test('邮局大厅阶段 B', page => verifyPostScene(page, postSceneRpc),
    { respond: postSceneRpc.respond, timezoneId: 'UTC', reducedMotion: 'reduce' });
  const postRpc = postMock();
  await test('进入邮局', page => verifyPost(page, postRpc), {
    respond: postRpc.respond, respondTransfers: () => ({ items: [], cursor: null }),
    timezoneId: 'UTC', reducedMotion: 'reduce',
  });
  const goldApartmentsRpc = marketMock();
  await test('金店与公寓楼阶段 C 离线验收', page => traceMarket(page, goldApartmentsRpc, verifyGoldApartments),
    { respond: goldApartmentsRpc.respond, timezoneId: 'UTC' });
  const marketRpc = marketMock();
  await test('夜市和钥匙铺离线验收', page => traceMarket(page, marketRpc, verifyMarket), { respond: marketRpc.respond, timezoneId: 'UTC' });
  const samplingRpc = marketMock();
  await test('六个场所地图抽样与降级节流', page => traceMarket(page, samplingRpc, verifyMarketCadence),
    { respond: samplingRpc.respond, reducedMotion: 'reduce' });
  const vaultRpc = vaultMock();
  await test('金库离线验收', page => verifyVault(page, vaultRpc),
    { respond: vaultRpc.respond, permissions: ['clipboard-read', 'clipboard-write'] });
  const lateVault = vaultMock();
  await test('金库晚进场回放', page => verifyVaultReplay(page, lateVault), { respond: lateVault.respond });
  const fxRpc = fxMock();
  await test('汇兑所离线验收', page => verifyFx(page, fxRpc), { respond: fxRpc.respond, permissions: ['clipboard-read', 'clipboard-write'] });
  const fxHistory = fxMock({ historical: true });
  await test('汇兑所样本回填', page => verifyFxBackfill(page, fxHistory), { respond: fxHistory.respond });
  const fxLate = fxMock();
  await test('汇兑所晚进场回放', page => verifyFxLate(page, fxLate), { respond: fxLate.respond });
  const fxCloseup = fxMock();
  await test('汇兑所大灯笼特写', page => verifyFxCloseup(page, fxCloseup), { respond: fxCloseup.respond });
  const bridgeRpc = bridgeMock();
  await test('跨链桥离线验收', page => verifyBridge(page, bridgeRpc), { respond: bridgeRpc.respond });
  const vendingRpc = vendingMock();
  await test('售货机巷离线验收', page => verifyVending(page, vendingRpc), { respond: vendingRpc.respond });
  for (const limit of ['requests', 'bytes']) {
    const rpc = vendingMock({ limit });
    await test('售货机巷回填上限 ' + limit, page => verifyVendingLimit(page, rpc, limit), { respond: rpc.respond });
  }
  // 冷进场的帧预算独立于此前连续运行场所用例的浏览器进程。
  await browser.close();
  browser = await chromium.launch({ executablePath, headless: true, args: frameArgs });
  await test('地图空闲预热及体育场首次进场帧预算', async page => {
    await page.addInitScript(() => {
      const frames = window.__stadiumFrames = [];
      let previous;
      requestAnimationFrame(function frame(now) {
        if (previous != null) frames.push({ time: now, gap: now - previous });
        previous = now;
        if (frames.length < 10_000) requestAnimationFrame(frame);
      });
    });
    await open(page, '?place=map&lang=en');
    await settled(page, 'map');
    await page.waitForFunction(() => performance.getEntriesByName('stadium-warm').length > 0);
    assert.equal((await place(page)).scenes.stadium, undefined);
    assert.equal(await page.evaluate(() => typeof window.__debug.state), 'undefined');
    const warm = await page.evaluate(() => {
      const [{ startTime, duration }] = performance.getEntriesByName('stadium-warm');
      const end = startTime + duration;
      const gaps = window.__stadiumFrames.filter(({ time }) => time > startTime && time <= end)
        .map(({ gap }) => gap).sort((a, b) => a - b);
      const requests = performance.getEntriesByType('resource')
        .filter(({ name, startTime: time }) => time >= startTime && time <= end && new URL(name).origin === location.origin);
      return { samples: gaps.length, medianMs: gaps[Math.floor(gaps.length / 2)], durationMs: duration, requests: requests.map(entry => entry.name) };
    });
    log('1440×900 地图预热帧', warm);
    assert.deepEqual(warm.requests, [], '预热期间不加载任何渲染资源');
    assert.ok(warm.samples > 0 && warm.medianMs <= 12, '地图预热帧时间中位数须不超过 12 ms');

    await focusStadium(page);
    await page.evaluate(() => document.addEventListener('click', () => {
      window.__stadiumEntryAt = performance.now();
    }, { capture: true, once: true }));
    await page.locator('.city-panel .city-primary').click();
    await settled(page, 'stadium');
    const first = await page.evaluate(() => new Promise(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const gaps = window.__stadiumFrames.filter(({ time }) => time >= window.__stadiumEntryAt).map(({ gap }) => gap);
        resolve({ samples: gaps.length, maxFrameMs: Math.max(...gaps) });
      }));
    }));
    log('1440×900 体育场首次进场 rAF', first);
    // 首次进场整场只发生一次（预热前一帧约 629 ms）。硬门槛 50 ms，目标 25 ms；超出目标只记日志，见 docs/plans/2026-12-06-city-polish-notes.md 遗留项。
    assert.ok(first.samples > 0 && first.maxFrameMs < 50, '体育场首次进场单帧须短于 50 ms');
    if (first.maxFrameMs >= 25) log(`遗留项：体育场首次进场最长单帧 ${first.maxFrameMs.toFixed(1)} ms，高于 25 ms 目标`);
  });
  await browser.close();
  browser = await chromium.launch({ executablePath, headless: true, args });

  await test('场所预取：城市首帧、空闲下载和悬停优先', async (page, chunks) => {
    const manifest = await (await page.request.get(base + '/venue-assets.json')).json();
    const mint = '/' + manifest.mint.find(file => /\/mint-[^/]+\.js$/.test(file));
    const vault = '/' + manifest.vault.find(file => /\/vault-[^/]+\.js$/.test(file));
    const requests = [];
    page.on('request', request => {
      if (request.resourceType() === 'fetch') requests.push(new URL(request.url()).pathname);
    });
    await page.addInitScript(() => {
      const fetch = window.fetch;
      window.fetch = function (input, init) {
        if (init?.priority === 'low' && typeof input?.pathname === 'string' && input.pathname.endsWith('/venue-assets.json')) {
          window.__venuePrefetchBoot = document.getElementById('city-boot').dataset.phase;
        }
        return fetch.call(this, input, init);
      };
    });
    await open(page, '?place=map&focus=vault&lang=zh');
    await settled(page, 'map');
    assert.ok(!chunks.has(vault), '非默认场所尚未受到悬停');
    await page.waitForRequest(request => new URL(request.url()).pathname === mint && request.resourceType() === 'fetch');
    assert.equal(await page.evaluate(() => window.__venuePrefetchBoot), 'ready');
    const entry = page.locator('.city-panel .city-primary');
    const warm = page.waitForResponse(response => new URL(response.url()).pathname === vault && response.request().resourceType() === 'fetch');
    await entry.hover();
    await warm;
    assert.ok(requests.includes(vault));
    assert.equal((await place(page)).scenes.vault, undefined, '预取期间未挂载场所');
    assert.equal(await page.locator('.venue-hud[data-venue=vault]').count(), 0);
    await entry.click();
    await settled(page, 'vault');
  }, { reducedMotion: 'reduce' });

  await test('场所预取：隐藏标签页取消进行中的下载', async page => {
    await page.addInitScript(() => {
      const fetch = window.fetch;
      let hidden = false;
      Object.defineProperty(document, 'hidden', { get: () => hidden });
      window.__setPrefetchHidden = value => {
        hidden = value;
        document.dispatchEvent(new Event('visibilitychange'));
      };
      window.fetch = function (input, init) {
        if (init?.priority === 'low' && /\/assets\/vault-[^/]+\.js$/.test(input?.pathname)) {
          window.__vaultPrefetchPending = true;
          return new Promise((_, reject) => init.signal.addEventListener('abort', () => {
            window.__vaultPrefetchAborted = true;
            reject(init.signal.reason);
          }, { once: true }));
        }
        return fetch.call(this, input, init);
      };
    });
    await open(page, '?place=map&focus=vault&lang=zh');
    await page.waitForFunction(() => document.querySelector('#city-boot').dataset.phase === 'ready');
    const entry = page.locator('.city-panel .city-primary');
    await entry.hover();
    await page.waitForFunction(() => window.__vaultPrefetchPending);
    await page.evaluate(() => window.__setPrefetchHidden(true));
    await page.waitForFunction(() => window.__vaultPrefetchAborted);
    await page.evaluate(() => window.__setPrefetchHidden(false));
    await entry.click();
    await settled(page, 'vault');
  }, { reducedMotion: 'reduce' });

  await test('场所预取：放映厅下载默认放映画面', async page => {
    const poster = '/cinema-fixture/ep01-arc-basics/ep01-arc-basics.jpg';
    await page.route('**/cinema-fixture/**', async route => {
      assert.equal(new URL(route.request().url()).pathname, poster);
      await route.fulfill({ body: '离线纹理夹具', contentType: 'image/jpeg' });
    });
    await open(page, '?place=map&focus=cinema&lang=zh');
    await page.waitForFunction(() => document.querySelector('#city-boot').dataset.phase === 'ready');
    const done = page.waitForResponse(response => new URL(response.url()).pathname === poster && response.ok());
    await page.locator('.city-panel .city-primary').hover();
    const response = await done;
    assert.equal(response.request().resourceType(), 'fetch');
    assert.equal((await place(page)).current, 'map');
  }, { cinema: { mediaBase: '/cinema-fixture', released: ['ep01-arc-basics'] }, reducedMotion: 'reduce' });

  await test('场所预取：取消冷进场后仍能悬停预取', async page => {
    const manifest = await (await page.request.get(base + '/venue-assets.json')).json();
    const registry = manifest.vault.find(file => /\/registry-[^/]+\.js$/.test(file));
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route('**/' + registry, async route => {
      if (route.request().resourceType() === 'script') await pending;
      await route.continue();
    });
    try {
      await open(page, '?place=map&focus=vault&lang=zh');
      const entry = page.locator('.city-panel .city-primary');
      const cold = page.waitForRequest(request => new URL(request.url()).pathname === '/' + registry && request.resourceType() === 'script');
      await entry.click();
      await cold;
      await escape(page);
      await page.waitForFunction(() => window.__debug.place().route.focus == null);
      const workshop = manifest.workshop.find(file => /\/workshop-[^/]+\.js$/.test(file));
      const warm = page.waitForRequest(request => new URL(request.url()).pathname === '/' + workshop && request.resourceType() === 'fetch');
      await page.locator('.city-pin[data-place=workshop]').hover();
      await warm;
      assert.equal((await place(page)).current, 'map');
    } finally { release(); }
  }, { reducedMotion: 'reduce' });

  for (const [id, query, lang] of [['map', '', 'en'], ['mint', '?place=mint&lang=zh', 'zh']]) {
    const highDensity = id === 'map';
    const width = highDensity ? 2560 : 1440;
    const maxBytes = highDensity ? 350_000 : 150_000;
    await test('首屏过渡：' + id + ' 立即显示插画并在首帧后交接', async page => {
      let releaseModule;
      const moduleGate = new Promise(resolve => { releaseModule = resolve; });
      await page.route(/\/assets\/index-[^/]+\.js$/, async route => {
        await moduleGate;
        await route.fallback();
      });
      const images = [];
      page.on('response', response => {
        if (response.request().resourceType() === 'image') images.push(response);
      });
      const poster = page.locator('#city-boot');
      const art = poster.locator('img');
      const bootEmblem = poster.locator('.city-emblem');
      let emblemBox;
      try {
        await page.goto(base + '/' + query, { waitUntil: 'commit' });
        await poster.waitFor({ state: 'visible', timeout: 3500 });
        assert.equal(await poster.getAttribute('data-phase'), 'download');
        assert.equal(await page.locator('#gl').count(), 0);
        assert.equal(await page.locator('html').getAttribute('lang'), lang === 'zh' ? 'zh-CN' : 'en');
        await poster.getByText('NIGHT CITY', { exact: true }).waitFor({ state: 'visible' });
        await poster.getByText('built on Arc', { exact: true }).waitFor({ state: 'visible' });
        assert.equal(await poster.getByText('不夜城 ·', { exact: true }).isVisible(), lang === 'zh');
        const artState = await art.evaluate(async img => {
          await img.decode();
          const style = getComputedStyle(img);
          return { url: new URL(img.currentSrc).pathname, fit: style.objectFit, duration: style.animationDuration };
        });
        assert.equal(artState.url, '/city-boot-' + width + '.webp', '首屏插画应按视口与像素密度选档');
        assert.equal(artState.fit, 'cover');
        assert.equal(artState.duration, highDensity ? '20s' : '0s');
        const artResponses = images.filter(response => /\/city-boot[^/]*\.webp$/.test(new URL(response.url()).pathname));
        assert.equal(artResponses.length, 1, '首屏只应下载命中的一档插画');
        assert.equal(artResponses[0].status(), 200);
        assert.ok((await artResponses[0].body()).length <= maxBytes, '首屏插画超出体积预算');
        emblemBox = await bootEmblem.boundingBox();
        assert.ok(emblemBox.width >= 40 && emblemBox.width <= 44);
      } finally {
        releaseModule();
      }
      await page.waitForFunction(id => {
        const state = window.__debug?.place?.();
        const phase = document.getElementById('city-boot')?.dataset.phase;
        return phase === 'ready' && state?.current === id && state.render.calls > 0;
      }, id);
      assert.equal(await poster.evaluate(el => getComputedStyle(el).transitionDuration), highDensity ? '0.6s, 0s' : '0s');
      if (id === 'map') {
        const hudEmblem = page.locator('.city-brand .city-emblem');
        assert.deepEqual(await hudEmblem.boundingBox(), emblemBox);
        assert.equal(await hudEmblem.innerHTML(), await bootEmblem.innerHTML());
      }
      await poster.waitFor({ state: 'hidden' });
    }, { deviceScaleFactor: highDensity ? 2 : 1, reducedMotion: highDensity ? 'no-preference' : 'reduce' });
  }

  await test('首屏过渡：入口分块失败时保留插画和错误提示', async page => {
    await page.route(/\/assets\/index-[^/]+\.js$/, route => route.abort('failed'));
    await open(page, '?lang=zh');
    await visible(page, '#city-boot[data-phase=failed]');
    assert.match(await page.locator('#city-boot [role=alert]').innerText(), /加载失败/);
    assert.ok(await page.locator('#city-boot img').isVisible());
    assert.ok(await page.locator('#city-boot img').evaluate(img => img.complete && img.naturalWidth > 0));
    assert.equal(await page.locator('#city-boot .city-boot-track').isVisible(), false);
  });

  await test('首屏过渡：无 WebGL 时隐藏海报并显示原提示', async page => {
    await open(page, '?place=map&lang=zh');
    const poster = page.locator('#city-boot[data-phase=unavailable]');
    assert.equal(await poster.count(), 1);
    assert.equal(await poster.isVisible(), false);
    assert.equal(await poster.locator('.city-boot-brand').isVisible(), false);
    await visible(page, '#webgl-notice');
    assert.equal((await page.locator('body').innerText()).trim(), '需要支持 WebGL2 的浏览器');
  }, { webgl2: false });

  const hudPostRpc = postMock();
  await test('卡片收起', checkHudHide, { respond: hudPostRpc.respond, timezoneId: 'UTC', reducedMotion: 'reduce' });

  await test('场所介绍：再点造币厂、飞行中再点金库、退出回总览', async page => {
    const pin = id => page.locator('.city-pin[data-place=' + id + ']');
    const panel = page.locator('.city-panel');
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    await pin('mint').click();
    await panel.getByRole('heading', { name: '造币厂', exact: true }).waitFor();
    await page.mouse.move(720, 450);
    await page.waitForFunction(() => window.__debug.place().hover === 'mint');
    // 选中后地图上的名字隐藏，指针旁提示再点进入，不再弹出重复的悬停卡。
    assert.equal(await pin('mint').isHidden(), true);
    await page.locator('.city-enter-tip', { hasText: '再点一下进入' }).waitFor();
    assert.equal(await page.locator('.city-hover').isHidden(), true);
    assert.equal(await page.locator('#gl').evaluate(canvas => getComputedStyle(canvas).cursor), 'pointer');
    await page.mouse.click(720, 450);
    await settled(page, 'mint');
    assert.ok(await marketDebug(page, 'mint'));
    await escape(page);
    await settled(page, 'map');
    assert.equal(new URL(page.url()).searchParams.has('focus'), false);

    await pin('vault').click();
    await page.locator('.city-flying').waitFor();
    // 飞行中所有名字都隐藏（含城区名），再点建筑本身排队进入。
    assert.equal(await page.locator('.city-labels > :not([hidden])').evaluateAll(els => els.filter(el => getComputedStyle(el).visibility !== 'hidden').length), 0);
    await page.waitForTimeout(500);
    const at = await page.evaluate(() => window.__debug.placeScreen('vault'));
    await page.mouse.click(at.x, at.y);
    assert.equal(await panel.isVisible(), false, '还在飞行时不能进入');
    await settled(page, 'vault');
    assert.ok(await marketDebug(page, 'vault'));
    await escape(page);
    await settled(page, 'map');

    await pin('fx').click();
    await panel.getByRole('heading', { name: '夜间汇兑所', exact: true }).waitFor();
    await mintEntry(page);
    await settled(page, 'fx');
    await page.getByRole('button', { name: '← 返回城市', exact: true }).click();
    await settled(page, 'map');
    assert.equal(new URL(page.url()).searchParams.has('focus'), false);
    assert.equal(await panel.isVisible(), false);
    const camera = (await place(page)).camera;
    assert.ok(Math.hypot(...camera.map((value, i) => value - [1150, 1550, 1800][i])) < 1);
    const recent = page.locator('.city-pin-recent[data-place=fx]');
    await recent.waitFor();
    await page.waitForTimeout(1750);
    assert.equal(await recent.count(), 1);
    await recent.waitFor({ state: 'detached', timeout: 1800 });

    await pin('post').click();
    await panel.getByRole('heading', { name: '邮局', exact: true }).waitFor();
    await panel.locator('.city-primary').waitFor();
    await page.mouse.move(720, 450);
    await page.waitForFunction(() => window.__debug.place().hover === 'post');
    await page.mouse.click(720, 450);
    await settled(page, 'post');
    assert.ok(await marketDebug(page, 'post'));
    await escape(page);
    await settled(page, 'map');
    assert.equal(new URL(page.url()).searchParams.has('focus'), false);
  });

  await test('闲置镜头环绕：聚焦场所后保持距离，鼠标和方向键立即停止', async page => {
    await open(page, '?place=map&focus=stadium&lang=zh');
    await settled(page, 'map');
    const heading = page.locator('.city-panel h2');
    await heading.waitFor();

    const waitForOrbit = async ([x, , z], timeout = 14_000) => page.waitForFunction(([x, z]) => {
      const [nextX, , nextZ] = window.__debug.place().camera;
      const turn = Math.atan2(nextX * z - nextZ * x, nextX * x + nextZ * z);
      return turn > .008;
    }, [x, z], { timeout });
    const checkStopped = async (event, input, quietMs = 300) => {
      await page.evaluate(event => {
        window.addEventListener(event, () => {
          window.__cityE2E.orbitInput = { camera: window.__debug.place().camera, at: performance.now() };
        }, { capture: true, once: true });
      }, event);
      await input();
      const before = await page.evaluate(quietMs => new Promise(resolve => {
        const { camera, at } = window.__cityE2E.orbitInput;
        const until = at + quietMs;
        let max = 0;
        function sample() {
          if (performance.now() >= until) return resolve({ camera, max });
          const next = window.__debug.place().camera;
          max = Math.max(max, Math.hypot(...next.map((value, i) => value - camera[i])));
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      }), quietMs);
      assert.ok(before.max < .001, '输入后直到本次闲置观察结束，镜头应保持静止');
      return before.camera;
    };

    // 从鼠标事件开始计时，检查接近 10 秒的静止区间，再观察缓入转动。
    const start = await checkStopped('pointermove', () => page.mouse.move(3, 480), 9950);
    await waitForOrbit(start, 3500);
    const moved = await checkStopped('pointermove', () => page.mouse.move(4, 480));
    const radius = ([x, y, z]) => Math.hypot(x, y - 30, z);
    assert.ok(Math.abs(radius(moved) - radius(start)) < .001, '绕体育场目标保持距离');
    assert.ok(Math.abs(moved[1] - start[1]) < .001, '保持俯仰角');
    await waitForOrbit(moved);
    await checkStopped('keydown', () => page.keyboard.press('ArrowRight'));
    assert.ok(await heading.isVisible(), '环绕期间介绍卡保持打开');
  }, { reducedMotion: 'no-preference', idleOrbitMs: 10_000 });

  await test('总览远景网格悬停', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const { render } = await place(page);
    assert.ok(!render.lod.nearIds.includes('vault'));
    const { x, y } = await page.evaluate(() => window.__debug.placeScreen('vault'));
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [x, y]), 'gl');
    await page.mouse.move(x, y);
    await page.waitForFunction(() => window.__debug.place().hover === 'vault');
  });

  await test('城市情绪天气：标签、强制雷雨闪电、关闭开关', async page => {
    const shaderErrors = [];
    page.on('console', message => {
      if (/WebGLProgram: Shader Error/.test(message.text())) shaderErrors.push(message.text());
    });
    await open(page, '?place=map&lang=zh&xmas=0');
    await settled(page, 'map');
    const chip = page.locator('.city-weather-chip');
    await chip.waitFor();
    assert.equal(await chip.getAttribute('aria-pressed'), 'true');
    await page.evaluate(() => window.__debug.weather('rain'));
    await page.waitForFunction(() => window.__debug.weather().rainDraws === 1);
    const rainTriangles = await page.evaluate(() => window.__debug.weather().rainTriangles);
    assert.ok(rainTriangles > 334, '俯瞰雨幕应有足量细雨丝');
    await page.evaluate(() => window.__debug.weather('storm'));
    await page.waitForFunction(() => window.__debug.weather().rainDraws === 1);
    assert.match(await chip.textContent(), /雷雨/);
    const stormTriangles = await page.evaluate(() => window.__debug.weather().rainTriangles);
    assert.ok(stormTriangles > rainTriangles && stormTriangles < 20_000);
    await chip.focus();
    const tooltip = page.locator('.city-weather-help');
    await tooltip.waitFor();
    assert.match(await tooltip.textContent(), /链上/);
    const flashes = await page.evaluate(() => {
      const weather = window.__debug.weather;
      const before = weather().strikes;
      window.__debug.injectSpectacle({
        kind: 'bridge', payload: { amount: 3_000_000, direction: 'in', domain: 6, protocol: 'cctp', vehicle: 'truck' },
      });
      return new Promise(resolve => {
        const start = performance.now();
        let count = 0, lit = false;
        function frame() {
          const current = weather();
          const next = current.flash > 0 && current.strikes === before + 1;
          if (next && !lit) count++;
          lit = next;
          if (count === 2 || performance.now() - start > 4000) resolve(count);
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    });
    assert.equal(flashes, 2, '两次云层亮起之间应有暗帧');
    const point = await page.evaluate(() => window.__debug.weather().flashPoint);
    assert.ok(point?.x >= .28 && point.x <= .72 && point.y < .12, '云内闪光的位置应在画面上方中段');
    await chip.click();
    assert.equal(await chip.getAttribute('aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => window.__debug.weather().rainDraws), 0);
    assert.equal(await page.evaluate(() => window.__debug.weather().flash), 0);
    await page.reload();
    await settled(page, 'map');
    await chip.waitFor();
    assert.equal(await chip.getAttribute('aria-pressed'), 'false');
    await chip.click();
    assert.equal(await chip.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(shaderErrors, [], '天气着色器应正常编译');
  });

  await test('场所介绍卡题图：桌面按需加载、放大和返回焦点', async page => {
    const requests = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/stories/')) requests.push(path);
    });
    // 即使指针停在欢迎卡出现的位置，也应等到真实交互才请求插画。
    await page.mouse.move(1290, 620);
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    await page.locator('#city-guide').waitFor();
    await page.waitForFunction(() => document.querySelector('#city-boot')?.dataset.phase === 'ready');
    assert.deepEqual(requests, [], '带自动欢迎卡的地图首屏也不请求插画');

    const panel = page.locator('.city-panel');
    const panelShot = async name => {
      if (!storyShots) return;
      await panel.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)));
      await storyShot(page, name);
    };
    const thumbnail = panel.getByRole('button', { name: '查看大图：Match Day' });
    const lightbox = page.getByRole('dialog', { name: '03 · Match Day · Arc City Stories' });
    await page.locator('.city-pin[data-place=stadium]').click();
    await thumbnail.waitFor();
    await storyImage(page, '03-Match-Day');
    assert.deepEqual(requests, ['/stories/03-Match-Day-720.webp']);
    assert.equal(await thumbnail.locator('img').getAttribute('loading'), 'lazy');
    assert.equal(await thumbnail.locator('img').getAttribute('decoding'), 'async');
    assert.deepEqual(await thumbnail.locator('img').evaluate(image => {
      const animation = image.getAnimations()[0];
      return [animation?.effect.getTiming().duration, animation?.effect.getTiming().iterations];
    }), [10000, 1]);
    await panelShot('stadium');
    await thumbnail.focus();
    await page.keyboard.press('Enter');
    await lightbox.waitFor();
    await storyImage(page, '03-Match-Day', 1800);
    assert.deepEqual(requests, ['/stories/03-Match-Day-720.webp', '/stories/03-Match-Day-1800.webp']);
    await storyShot(page, 'lightbox');
    await escape(page);
    await lightbox.waitFor({ state: 'hidden' });
    await panel.getByRole('heading', { name: '中央体育场', exact: true }).waitFor();
    assert.ok(await thumbnail.evaluate(button => button === document.activeElement));
    assert.equal((await place(page)).current, 'map');

    await page.locator('#langBtn').click();
    const english = panel.getByRole('button', { name: 'View full illustration: Match Day' });
    await english.click();
    await lightbox.waitFor();
    await page.mouse.click(15, 15);
    await lightbox.waitFor({ state: 'hidden' });
    assert.ok(await english.evaluate(button => button === document.activeElement));
    await page.locator('#langBtn').click();
    await escape(page);
    await panel.waitFor({ state: 'hidden' });
    // 关闭引导后，回到总览可以逐个检查不同场所的卡片。
    await page.locator('#city-guide .city-guide-done').click();
    for (const [id, file] of [['arcade', '04-Arcade'], ['dock', '06-Harbour']]) {
      await page.locator('.city-pin[data-place=' + id + ']').click();
      await storyImage(page, file);
      await panelShot(id);
      await escape(page);
      await panel.waitFor({ state: 'hidden' });
    }
    await page.locator('.city-pin[data-place=mint]').click();
    await panel.getByRole('heading', { name: '造币厂', exact: true }).waitFor();
    await panel.getByRole('button', { name: '查看大图：The Mint' }).waitFor();
    await storyImage(page, '10-The-Mint');
  }, { skipCityHints: false });

  await test('场所介绍卡题图：核对新增场所与跨链桥', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const panel = page.locator('.city-panel');
    for (const [id, { file, title }] of Object.entries(storyArt).filter(([id, art]) => art.file >= '09-' && id !== 'xmas-house')) {
      await focusVenue(page, id);
      const button = panel.getByRole('button', { name: '查看大图：' + title, exact: true });
      await button.waitFor();
      await storyImage(page, file);
      const image = button.locator('img');
      if (id === 'exchange') {
        const rightEdge = await image.evaluate(node => {
          const style = getComputedStyle(node.closest('.story-art'));
          const visible = node.clientWidth / (3 * node.clientHeight);
          return Math.max(...['--story-focus', '--story-pan'].map(key =>
            visible + (1 - visible) * parseFloat(style.getPropertyValue(key)) / 100));
        });
        assert.ok(rightEdge <= 0.85, '交易所题图应裁掉右侧行情屏');
      }
      if (storyShots) {
        await page.locator('.city-flying').waitFor({ state: 'hidden' });
        await panel.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)));
        // 固定动画在两个端点，检查同一机位的起始和结束构图。
        await image.evaluate(node => {
          const [pan] = node.getAnimations();
          pan.pause();
          pan.currentTime = 0;
        });
        await storyShot(page, file);
        await image.evaluate(node => node.getAnimations()[0].finish());
        await storyShot(page, 'pan/' + file);
      }
    }
  });

  await test('城市漫游：桌面入口、驾驶、穿梭到站和返回总览', async (page, chunks) => {
    const requests = new Set();
    const warnings = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/assets/roam/')) requests.add(path);
    });
    page.on('console', message => {
      if (/道路漫游加载失败|漫游画质资源加载失败|WebGLProgram: Shader Error/.test(message.text())) warnings.push(message.text());
    });
    const hasRoamChunk = () => [...chunks].some(path => /^\/assets\/roam-[^/]+\.js$/.test(path));
    const roamState = () => page.evaluate(() => window.__debug.roam());
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const entry = page.getByRole('button', { name: '漫游', exact: true });
    await entry.waitFor();
    assert.equal(new URL(page.url()).searchParams.has('roam'), false);
    assert.ok(!hasRoamChunk() && requests.size === 0, '总览不预载漫游代码或素材');
    const { camera } = await roamState();

    await entry.click();
    await visible(page, '.roam-hud');
    const departure = await roamState();
    assert.ok(hasRoamChunk(), '点击漫游后加载功能分块');
    assert.ok(departure.assets.vehicle && departure.assets.asphalt, '使用完整车模和路面贴图');
    for (const filename of ['roadster-2020.pack', 'asphalt_02_diff.webp', 'asphalt_02_nor.webp', 'asphalt_02_rough.webp']) {
      assert.ok(requests.has('/assets/roam/' + filename), '点击漫游后加载 ' + filename);
    }
    const departureArt = page.locator('.roam-hud').getByRole('button', { name: '查看大图：After Dark' });
    await storyImage(page, '07-After-Dark');
    await storyShot(page, 'roam');
    await departureArt.click();
    const lightbox = page.getByRole('dialog', { name: '07 · After Dark · Arc City Stories' });
    await lightbox.waitFor();
    await escape(page);
    await lightbox.waitFor({ state: 'hidden' });
    await departureArt.waitFor();

    await page.keyboard.down('w');
    try {
      await page.waitForFunction(({ origin, start }) => {
        const { point, speed } = window.__debug.roam();
        return performance.now() - start >= 2000 && speed > 5 &&
          Math.hypot(point[0] - origin[0], point[1] - origin[1]) > 15;
      }, { origin: departure.point, start: await page.evaluate(() => performance.now()) });
    } finally {
      await page.keyboard.up('w');
    }
    await departureArt.waitFor({ state: 'hidden' });

    const next = await page.getByRole('button', { name: /^下一站：/ }).textContent();
    const { stop: previous } = await roamState();
    await page.keyboard.press('n');
    await page.waitForFunction(() => window.__debug.roam().warping);
    await page.waitForFunction(previous => {
      const { warping, near, stop, speed } = window.__debug.roam();
      return !warping && stop !== previous && near === stop && speed === 0;
    }, previous);
    const arrived = await roamState();
    const name = await page.locator(`.roam-station[data-place="${arrived.stop}"] strong`).innerText();
    assert.ok(name && next.includes('下一站：' + name), '到站站牌显示原先预告的场所');

    await escape(page);
    await page.locator('.roam-hud').waitFor({ state: 'detached' });
    await settled(page, 'map');
    await entry.waitFor();
    const { camera: returned } = await roamState();
    assert.ok(Math.hypot(...returned.map((value, i) => value - camera[i])) < 1, '返回入场前的总览机位');
    assert.deepEqual(warnings, [], '漫游资源和着色器错误');
  });

  await test('城市漫游：追光到达弹出交易故事卡', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    await page.getByRole('button', { name: '漫游', exact: true }).click();
    await visible(page, '.roam-hud');
    await page.evaluate(() => {
      const debug = window.__debug;
      const { point } = debug.roamChase('gold', { tier: 'major', amount: 999.98 });
      const [x, z] = debug.roam().point;
      debug.roamChaseMove('stadium', { heading: Math.atan2(x - point[0], z - point[1]) });
    });
    await page.locator('.roam-chase-bar').getByText('追光 · 金店 · 999.98 USDC 转账').waitFor();
    await page.locator('.roam-chase-arrow').waitFor();
    assert.match(await page.locator('.roam-chase-readout').innerText(), /^0:\d{2} · \d+ m$/);
    await page.evaluate(() => window.__debug.roamChaseMove('gold'));
    const story = page.locator('.roam-chase-card');
    await story.waitFor();
    await story.getByText('999.98 USDC', { exact: true }).waitFor();
    await story.getByText(/第 1 束光/).waitFor();
    await story.getByRole('button', { name: '在总览查看' }).click();
    await page.locator('.roam-hud').waitFor({ state: 'detached' });
    await page.locator('.city-panel h2').getByText('金店', { exact: true }).waitFor();
    await page.locator('.city-panel .venue-detail').getByText('999.98 USDC', { exact: true }).waitFor();
    const state = await place(page);
    assert.equal(state.current, 'map');
    assert.equal(state.route.focus, 'gold');
  });

  await test('场所介绍：双语卡片、悬停卡与截图', async page => {
    const dir = root + 'output/intro/';
    mkdirSync(dir, { recursive: true });
    const shot = name => page.screenshot({ path: dir + name + '.png', animations: 'disabled' });
    const panel = page.locator('.city-panel');
    const hover = page.locator('.city-hover');
    const banned = /\b(?:tx|hash|x402|gateway|cctp|permit2|entrypoint|erc-20)\b|0x|哈希|#\d+\s*@/i;
    for (const lang of ['zh', 'en']) {
      await open(page, '?place=map&lang=' + lang);
      await settled(page, 'map');
      await visible(page, '.city-pin[data-place=stadium]');
      const ids = await page.locator('.city-pin').evaluateAll(pins => pins.map(pin => pin.dataset.place));
      assert.equal(ids.length, LAYOUT.length + 1);
      if (lang === 'zh') {
        for (const id of ['mint', 'vending', 'post', 'newsstand']) {
          await page.locator('.city-pin[data-place=' + id + ']').hover();
          await hover.waitFor();
          assert.equal((await hover.boundingBox()).width, 280);
          assert.doesNotMatch(await hover.locator('.city-intro dd').first().innerText(), banned);
          assert.deepEqual(await hover.locator('dt').allTextContents(),
            id === 'newsstand' ? ['这是什么'] : ['这是什么', '放映']);
          await shot('hover-' + id);
        }
      }
      await page.mouse.move(5, 440);
      for (const id of ids) {
        await focusVenue(page, id);
        await panel.waitFor();
        assert.equal((await panel.boundingBox()).width, 340);
        // 夜校片名沿用定稿，可包含相关标准和产品名。
        const copy = await panel.evaluate(node => {
          const titles = node.querySelector('.city-cinema');
          if (!titles) return node.innerText;
          return [...node.children].flatMap(child => child === titles.parentElement
            ? [...child.children].filter(row => row !== titles).map(row => row.innerText)
            : child.innerText).join('\n');
        });
        assert.doesNotMatch(copy, banned, id);
        assert.equal(await panel.locator('.city-hop').count(), 0);
        assert.ok(await panel.locator('.city-intro dt').count());
        assert.doesNotMatch((await panel.locator('.city-intro dt').allTextContents()).join('\n'), /^(?:此刻|Now)$/m);
        await shot(lang + '-' + id);
      }
    }
  }, { reducedMotion: 'reduce' });

  const newsRequests = [];
  let extra = false;
  await testCinema(test, open, settled);
  await testAmbientMode(test, open, settled, lighthouseMock);
  await test('报刊亭：地图入口、列表、搜索、号外和高档预算', async (page, chunks) => {
    const dir = process.env.CITY_NEWSSTAND_SHOTS ?? root + 'output/venue-newsstand';
    mkdirSync(dir, { recursive: true });
    const shot = name => page.screenshot({ path: dir + '/newsstand-' + name + '.png' });
    const venue = page.locator('[data-venue=newsstand]');
    const debug = () => marketDebug(page, 'newsstand');
    await page.clock.install();
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const pin = page.locator('.city-pin[data-place=newsstand]');
    await pin.waitFor();
    await page.waitForFunction(() => window.__debug.marketMap().samples.newsstand?.time);
    assert.deepEqual(newsRequests.map(url => url.searchParams.get('limit')), ['1']);
    assert.ok(![...chunks].some(path => /\/assets\/newsstand-.*\.js$/.test(path)), '地图不预载报刊亭');
    const verifyPins = async () => {
      const boxes = await page.locator('.city-labels button:visible').evaluateAll(labels =>
        labels.map(label => ({ id: label.dataset.place, ...label.getBoundingClientRect().toJSON() })));
      const kiosk = boxes.find(box => box.id === 'newsstand');
      assert.ok(kiosk, '报刊亭名牌可见');
      for (const box of boxes.filter(box => box !== kiosk)) {
        assert.ok(box.right <= kiosk.left || box.left >= kiosk.right ||
          box.bottom <= kiosk.top || box.top >= kiosk.bottom, '报刊亭名牌与 ' + box.id + ' 重叠');
      }
    };
    await verifyPins();
    await page.getByRole('button', { name: '市政区', exact: true }).click();
    await page.waitForFunction(() => {
      const camera = window.__debug.place().camera;
      return Math.hypot(camera[0] - 50, camera[1] - 510, camera[2] - 1540) < 1;
    });
    await page.locator('.city-flying').waitFor({ state: 'hidden' });
    await pin.waitFor();
    await verifyPins();
    await shot('map');
    await pin.click();
    await page.locator('.city-panel h2').getByText('报刊亭', { exact: true }).waitFor();
    assert.equal(await page.locator('.city-panel .city-metric').count(), 0);
    await shot('map-entry');
    await mintEntry(page);
    await settled(page, 'newsstand');
    assert.equal(new URL(page.url()).searchParams.get('place'), 'newsstand');
    await venue.getByRole('button', { name: /Circle 发布 USDC 储备更新/ }).waitFor();
    await venue.getByRole('combobox', { name: '频道' }).locator('option[value=hl]').waitFor({ state: 'attached' });
    assert.equal(await venue.getByRole('combobox', { name: '频道' }).locator('option').count(), newsChannels.channels.length + 1);
    const initial = await debug();
    assert.equal(initial.items, newsFixture.items.length);
    assert.equal(initial.request, 'ready');
    assert.equal(initial.ambient.actors, 4);
    budget(initial.render, 'high', 220, 200_000, '报刊亭高档预算');
    await shot('zh');
    const collapse = venue.locator('.venue-hud-toggle');
    await collapse.click();
    assert.equal(await collapse.getAttribute('aria-expanded'), 'false');
    assert.equal(await venue.locator('.newsstand-list').isVisible(), false);
    await collapse.click();
    await venue.getByRole('button', { name: /Circle 发布 USDC 储备更新/ }).click();
    const detail = venue.getByRole('dialog');
    await detail.getByText(/新一版数据现已公开/).waitFor();
    await detail.getByText('AI 生成，仅供参考').waitFor();
    assert.equal(await detail.getByRole('link', { name: '查看原文' }).getAttribute('href'), newsFixture.items[0].source_url);
    await escape(page);
    await detail.waitFor({ state: 'hidden' });
    extra = true;
    await page.clock.fastForward(30_001);
    await page.waitForFunction(() => window.__debug.venue('newsstand').extras === 1);
    await venue.locator('.newsstand-new').getByText('街角号外：新公告已到').waitFor();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    budget((await debug()).render, 'high', 220, 200_000, '报刊亭挂号外高档预算');
    await venue.getByRole('button', { name: 'USDC', exact: true }).click();
    await venue.getByText('接口返回 3 条，精确匹配 2 条').waitFor();
    assert.equal(await venue.locator('.newsstand-row').count(), 2);
    await venue.getByRole('checkbox', { name: '显示全部接口结果' }).check();
    assert.equal(await venue.locator('.newsstand-row').count(), 3);
    await page.locator('#langBtn').click();
    await venue.getByText('API returned 3 · 2 exact matches').waitFor();
    await venue.getByText('Circle publishes its USDC reserve update', { exact: true }).waitFor();
    await shot('en');
    const search = venue.getByRole('searchbox', { name: 'Search news' });
    await search.fill('Arc');
    await search.press('Enter');
    await venue.getByText('API returned 6 · 0 exact matches').waitFor();
    await venue.getByText('No related news in the past 30 days').waitFor();
    await venue.getByRole('button', { name: 'Official Links', exact: true }).click();
    const links = venue.locator('.newsstand-official a');
    assert.deepEqual(await links.evaluateAll(nodes => nodes.map(a => [a.href, a.target, a.rel])), [
      'https://www.circle.com/pressroom', 'https://www.circle.com/blog', 'https://www.arc.io/blog',
      'https://developers.circle.com/', 'https://docs.arc.io/',
    ].map(url => [url, '_blank', 'noopener noreferrer']));
    await escape(page);
    await settled(page, 'map');
    await page.clock.fastForward(120_001);
    await page.waitForFunction(() => Date.now() - window.__debug.marketMap().samples.newsstand?.at < 10_000);
    assert.equal(newsRequests.filter(url => url.searchParams.get('limit') === '1').length, 2);
    assert.equal(newsRequests.filter(url => url.searchParams.get('limit') === '20').length, 2);
  }, { respondNews(url) {
    newsRequests.push(url);
    if (extra && url.searchParams.get('limit') === '20') return {
      items: [{ ...newsFixture.items[0], no: 932, time: '2026-12-08T14:15:00Z',
        zh: '街角号外：新公告已到', en: 'Extra edition: a new notice arrives' }, ...newsFixture.items],
    };
    return newsResponse(url);
  }, timezoneId: 'UTC' });

  const dock = dockMock();
  await test('码头：回填 V3 流动性后批量补全币对', async page => {
    await page.clock.install({ time: dock.time });
    await open(page, '?place=dock&lang=zh');
    await settled(page, 'dock');
    const hint = page.locator('.venue-ambient-hint', { hasText: '红纹箱 = 撤流动性' });
    await hint.waitFor();
    await page.locator('.dock-legend', { hasText: '红纹箱 = 撤流动性' }).waitFor();
    const row = marketRows(page, 'dock').filter({ hasText: 'USDC / cirBTC' });
    await row.waitFor();
    assert.equal((await marketDebug(page, 'dock')).backfill.events, 1);
    assert.deepEqual(dock.batches, [[
      { to: dock.pool, data: '0x0dfe1681' }, { to: dock.pool, data: '0xd21220a7' },
    ]]);
  }, { respond: dock.respond, timezoneId: 'UTC', reducedMotion: 'reduce' });

  const exchange = exchangeMock();
  await test('交易所：地图入口、行情动作、链上详情和高档预算', (page, chunks) => checkExchange(page, chunks, exchange),
    { respond: exchange.respond, timezoneId: 'UTC' });
  await test('交易所：旧链接直达大厅', async (page, chunks) => {
    await open(page, '?place=exchange&lang=en&net=testnet');
    await settled(page, 'exchange');
    await visible(page, '[data-venue=exchange] .venue-scoreboard');
    const venue = page.locator('[data-venue=exchange]');
    await venue.getByRole('button', { name: 'Channels', exact: true }).waitFor();
    assert.equal(await venue.locator('.venue-scoreboard dt').filter({ hasText: 'Automated trade share' })
      .locator('+ dd').textContent(), '—');
    assert.ok([...chunks].some(path => /\/assets\/exchange-.*\.js$/.test(path)));
    assert.equal((await marketDebug(page, 'exchange')).cells, 12);
  }, { reducedMotion: 'reduce' });

  await test('城市脉搏条：双语紧凑列宽与减少动态效果', async page => {
    await open(page, '?place=map&lang=en');
    await settled(page, 'map');
    const pulse = page.locator('.city-pulse');
    const cells = pulse.locator('.city-pulse-cell');
    const fixture = await pulse.evaluateHandle(bar => {
      const rows = [...bar.querySelectorAll('.city-pulse-reading')];
      let readings = [];
      const sync = () => readings.forEach(([value, unit], i) => {
        const row = rows[i];
        const number = row.querySelector('b');
        const suffix = row.querySelector('small');
        const tone = i === 2 ? 'district' : '';
        if (row.dataset.tone !== tone) row.dataset.tone = tone;
        if (number.textContent !== value) number.textContent = value;
        if (suffix.textContent !== unit) suffix.textContent = unit;
      });
      // 测量期间保留测试读数，避免被实时更新覆盖。
      const observer = new MutationObserver(sync);
      observer.observe(bar, { childList: true, subtree: true, attributeFilter: ['data-tone'] });
      return {
        show(next) { readings = next; sync(); },
        close() { observer.disconnect(); },
      };
    });
    const setReadings = async readings => {
      await fixture.evaluate((fixture, readings) => fixture.show(readings), readings);
      // 等待每格接收当前读数的固有宽度。
      await page.waitForFunction(() => [...document.querySelectorAll('.city-pulse-cell')].every(cell => {
        const width = cell.querySelector('.city-pulse-reading').getBoundingClientRect().width;
        return Math.abs(parseFloat(cell.style.getPropertyValue('--pulse-reading')) - width) < .1;
      }));
    };
    const widths = () => pulse.evaluate(bar => [bar, ...bar.children].map(node => node.getBoundingClientRect().width));
    const checkFit = () => cells.evaluateAll(nodes => nodes.every(cell => {
      const row = cell.querySelector('.city-pulse-reading');
      const value = row.querySelector('b');
      const label = document.createRange();
      label.selectNodeContents(cell.querySelector('.city-pulse-label'));
      const right = cell.getBoundingClientRect().right;
      return row.getBoundingClientRect().right <= right && value.scrollWidth <= value.clientWidth
        && label.getBoundingClientRect().right < right;
    }));
    const typical = locale => [['123,456.78', 'USDC'], locale === 'zh' ? ['1,234', '笔'] : ['1,234', 'events'],
      locale === 'zh' ? ['市集区', '1.32×'] : ['Market', '1.32×'], ['0.50', 's'],
      locale === 'zh' ? ['12.3', '笔/分'] : ['12.3', '/min']];
    const checkWidths = async locale => {
      const readings = typical(locale);
      await setReadings(readings);
      const base = await widths();
      assert.ok(base[0] >= 540 && base[0] <= 565, locale + ' 典型读数宽度为 ' + base[0]);
      assert.equal((await pulse.boundingBox()).height, 46);
      assert.ok(await checkFit(), '典型读数应完整显示');
      await setReadings(readings.map(([value, unit], i) =>
        [i === 2 ? value : value.replace(/\d/g, '8'), unit.replace('1.32×', '8.88×')]));
      assert.deepEqual(await widths(), base, '位数相同的数值应保持列宽');
      const overflow = [['12,345,678.90', 'USDC'], ['1,234,567', readings[1][1]],
        [locale === 'zh' ? '市集区' : 'Financial District', '1234.56×'], ['123.45', 's'], ['12345.6', readings[4][1]]];
      for (const [index, reading] of overflow.entries()) {
        await setReadings(readings.map((entry, i) => i === index ? reading : entry));
        const expanded = await widths();
        assert.ok(expanded[index + 2] > base[index + 2], '超宽读数应撑宽所在格');
        assert.deepEqual(expanded.slice(1).filter((_, i) => i !== index + 1),
          base.slice(1).filter((_, i) => i !== index + 1));
        assert.ok(await checkFit(), '超宽读数应完整显示');
      }
      await setReadings(readings);
      log('脉搏条典型列宽', { locale, width: base[0] });
    };

    assert.deepEqual(await cells.locator('.city-pulse-label').allTextContents(),
      ['Volume', 'City events', 'Hottest district', 'Block time', 'Cross-chain']);
    assert.equal(await pulse.locator('.city-pulse-live').textContent(), 'LIVE');
    await checkWidths('en');
    await page.locator('#langBtn').click();
    assert.equal(await pulse.locator('.city-pulse-live').textContent(), '实时');
    assert.deepEqual(await cells.locator('.city-pulse-label').allTextContents(),
      ['流转', '全城事件', '最热城区', '出块间隔', '跨链']);
    await checkWidths('zh');
    await fixture.evaluate(fixture => fixture.close());
    await fixture.dispose();

    const live = pulse.locator('.city-pulse-live');
    const animation = () => live.evaluate(el => getComputedStyle(el, '::before').animationName);
    const volume = cells.first();
    assert.equal(await animation(), 'none');
    assert.equal(await volume.evaluate(el => getComputedStyle(el).transitionDuration), '0s');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert.notEqual(await animation(), 'none');
    const duration = await volume.evaluate(el => new Promise(resolve => {
      el.addEventListener('transitionend', event => resolve(event.elapsedTime), { once: true });
      el.querySelector('b').textContent = '12,345,678.90';
      setTimeout(() => resolve(0), 1000);
    }));
    assert.equal(duration, .2);
  }, { reducedMotion: 'reduce' });

  await test('城市时光机：打开即可回放近 60 分钟', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const entry = page.locator('#city-rewind-entry');
    await entry.waitFor();
    await page.waitForFunction(() => document.querySelector('#city-rewind-entry')?.title.includes('最近 60 分钟'));
    assert.equal(await entry.isEnabled(), true);
    await entry.click();
    const panel = page.locator('.city-rewind-panel');
    await panel.waitFor();
    assert.match(await panel.locator('.city-rewind-coverage').textContent(), /最近 60 分钟/);
    assert.equal(Number(await panel.locator('.city-rewind-scrub').getAttribute('max')), 3_600_000);
    const marker = panel.locator('.city-rewind-major');
    assert.equal(await marker.count(), 1);
    await marker.click();
    await page.waitForFunction(() => document.querySelector('.city-rewind-badge')?.isConnected);
    assert.equal((await place(page)).route.focus, 'bridge');
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
  }, { respondRecent(search) {
    if (!search.has('curve')) return;
    const toMs = Date.now(), fromMs = toMs - 3_600_000;
    const minutes = Array.from({ length: 60 }, (_, i) => ({ counts: { bridge: i % 8 }, events: [] }));
    minutes[20].events.push({ at: fromMs + 1_200_000, place: 'bridge', kind: 'bridge:in', tier: 'major', amount: 250_000 });
    minutes[40].events.push({ at: fromMs + 2_400_000, place: 'stadium', kind: 'usdc.transfer', tier: 'medium', amount: 300 });
    return { scope: 'curve', version: 1, net: 'mainnet', generatedAt: toMs, fromMs, toMs, sampled: true, minutes };
  } });

  await test('城市时光机：回放、跳到大事、退出回实时', async (page, chunks) => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const entry = page.locator('#city-rewind-entry');
    await entry.waitFor();
    assert.equal(await entry.isDisabled(), true);
    assert.match(await entry.getAttribute('title'), /城市正在记录/);
    await page.keyboard.press('t');
    assert.equal(await page.locator('.city-rewind-panel').count(), 0);
    const lazy = () => [...chunks].some(path => /\/assets\/rewind-panel-.*\.js$/.test(path));
    assert.equal(lazy(), false);
    await page.evaluate(() => window.__debug.rewindSeed(14, { majors: ['bridge', 'mint'], mediums: ['stadium', 'bazaar'] }));
    await page.waitForFunction(() => !document.getElementById('city-rewind-entry').disabled);
    const measure = () => page.evaluate(() => new Promise(resolve => {
      const gaps = [];
      let previous, warm = 30;
      requestAnimationFrame(function frame(now) {
        // 给两种模式相同的预热时间，采样排除切换画面的首帧。
        if (warm > 0) warm--;
        else if (previous != null) gaps.push(now - previous);
        previous = now;
        if (gaps.length < 120) requestAnimationFrame(frame);
        else {
          gaps.sort((a, b) => a - b);
          resolve({ medianMs: gaps[60], maxMs: gaps.at(-1), frames: gaps.length });
        }
      });
    }));
    const liveFrames = rewindShots && await measure();
    await page.keyboard.press('t');
    const panel = page.getByRole('region', { name: '城市时光机' });
    await panel.waitFor();
    assert.equal(lazy(), true);
    assert.match(await panel.innerText(), /可回放最近 14 分钟/);
    assert.equal(await panel.getByRole('button', { name: '30×' }).getAttribute('aria-pressed'), 'true');
    await page.locator('.city-rewind-badge').getByText('回放中').waitFor();
    const pulseCells = page.locator('.city-pulse > div:visible');
    assert.equal(await pulseCells.count(), 1);
    assert.equal(await pulseCells.locator('.city-pulse-label').textContent(), '回放时刻活动量');
    assert.match(await pulseCells.locator('.city-pulse-reading > b').textContent(), /^[\d,]+$/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.evaluate(() => getComputedStyle(document.body, '::after').backgroundImage), 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const seek = panel.getByRole('slider');
    const position = async () => Number(await seek.inputValue());
    const start = await position();
    await page.keyboard.press('Space');
    await page.waitForFunction(start => Number(document.querySelector('.city-rewind-scrub').value) > start, start);
    if (rewindShots) log('1440×900 时光机 rAF', { live: liveFrames, replay30x: await measure() });
    await page.keyboard.press('Space');
    if (rewindShots) {
      mkdirSync(rewindShots, { recursive: true });
      await page.screenshot({ path: rewindShots + '/rewind-panel.png' });
    }
    const area = await seek.boundingBox();
    await page.mouse.move(area.x + 8, area.y + area.height - 4);
    await page.mouse.down();
    await page.mouse.move(area.x + area.width * .23, area.y + area.height - 4, { steps: 12 });
    await page.mouse.up();
    const scrubbed = await position();
    assert.ok(scrubbed > start + 100_000, '拖动后显示目标时间的活动');
    if (rewindShots) await page.screenshot({ path: rewindShots + '/rewind-scrub.png' });
    await page.keyboard.press('ArrowRight');
    const first = await position();
    assert.ok(first > start);
    await page.keyboard.press('ArrowRight');
    assert.ok(await position() > first);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await position(), first);
    const marker = panel.locator('.city-rewind-major').first();
    await marker.click();
    await page.locator('.city-panel h2').getByText('跨链桥', { exact: true }).waitFor();
    await page.locator('.city-broadcast-message').filter({ hasText: /^回放 · 跨链桥/ }).waitFor();
    if (rewindShots) await page.screenshot({ path: rewindShots + '/rewind-major.png' });
    await page.evaluate(() => window.__debug.injectSpectacle({
      kind: 'mint', payload: { amount: 6_000_000, symbol: 'USDC' },
    }));
    assert.match(await page.locator('.city-broadcast-message').innerText(), /^回放/);
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.city-rewind-badge').count(), 0);
    assert.equal(await pulseCells.count(), 6);
    await page.locator('.city-broadcast-message').filter({ hasText: /^造币厂/ }).waitFor();
    assert.equal((await place(page)).route.focus, 'bridge', 'Esc 只关闭时光机');
    await open(page, '?place=map&lang=en&tv=1');
    await settled(page, 'map');
    assert.equal(await entry.isHidden(), true, 'TV 模式隐藏时光机入口');
  });

  await test('城市大事件：总览光柱可悬停并点击聚焦场所', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    await page.evaluate(() => window.__debug.injectSpectacle({
      kind: 'bridge', payload: { amount: 3_000_000, direction: 'in', domain: 6, protocol: 'cctp', vehicle: 'truck' },
    }));
    await page.locator('.city-broadcast-message').filter({ hasText: /跨链桥 · (?:回家过节 · )?Base → Arc/ }).waitFor();
    const pin = page.locator('.city-pin[data-place=bridge][data-spectacle=major]');
    const note = page.locator('.city-spectacle-note:visible').filter({ hasText: 'Base → Arc · 300 万' });
    await pin.waitFor();
    await note.waitFor();
    assert.equal(await page.locator('[data-spectacle]:not(.city-pin[data-place])').count(), 0);
    assert.notEqual(await pin.evaluate(node => getComputedStyle(node, '::before').animationName), 'none');
    assert.ok(await note.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return [...document.querySelectorAll('.city-pin:not([hidden]), .city-district:not([hidden]), .city-panel:not([hidden])')]
        .every(label => {
          const box = label.getBoundingClientRect();
          return rect.right <= box.left || rect.left >= box.right || rect.bottom <= box.top || rect.top >= box.bottom;
        });
    }), '事件短播报须避开地图标注和场所面板');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await pin.evaluate(node => getComputedStyle(node, '::before').animationName), 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const target = await page.waitForFunction(() => window.__debug.spectacles()?.find(event => event.place === 'bridge')?.point);
    const { x, y } = await target.jsonValue();
    await page.mouse.move(x, y);
    await page.locator('.city-hover').getByText(/刚刚.*Base → Arc/).waitFor();
    await page.mouse.click(x, y);
    await page.locator('.city-panel h2').getByText('跨链桥', { exact: true }).waitFor();
    assert.equal((await place(page)).route.focus, 'bridge');
    assert.equal((await place(page)).current, 'map');
  });

  const broadcastWhale = lighthouseMock(34_919_148);
  const messengerAddress = Object.entries(REGISTRY.mainnet.bridge.contracts)
    .find(([, { name }]) => name === 'TokenMessengerV2')[0];
  await test('城市体验：双语、标注、广播、关于和体育场返回', async (page, chunks) => {
    mkdirSync(uxShots, { recursive: true });
    const shot = name => page.screenshot({ path: uxShots + name + '.png', animations: 'disabled' });
    await open(page, '?place=map&lang=en');
    await settled(page, 'map');
    await page.locator('.city-heart').filter({ hasText: '#34,919,148' }).waitFor();
    const placePins = page.locator('.city-pin[data-place]');
    assert.equal(await placePins.count(), LAYOUT.length + 1);
    assert.equal(await page.locator('.city-district').count(), 4);
    await shot('map-en');
    await fixShot(page, '01-map-en');
    assert.match(await page.locator('.city-broadcast').innerText(), /City feed.*No new broadcasts/s);
    assert.equal(await placePins.filter({ visible: true }).count(), LAYOUT.length + 1);
    assert.equal(await page.locator('.city-district:visible').count(), 4);
    assert.equal(await page.locator('.city-disclaimer').count(), 0);
    const feedHead = await page.evaluate(() => window.__debug.feed().lastBlock);
    await page.locator('#langBtn').click();
    assert.match(await page.locator('.city-pulse').innerText(), /出块间隔/);
    assert.equal(new URL(page.url()).searchParams.get('lang'), 'zh');
    assert.equal(await page.evaluate(() => window.__debug.feed().lastBlock), feedHead);
    await shot('map-zh');
    await fixShot(page, '02-map-zh');
    assert.equal(await placePins.filter({ visible: true }).count(), LAYOUT.length + 1);
    const overlaps = await page.locator('.city-pin:visible, .city-district:visible').evaluateAll(labels => {
      const boxes = labels.map(label => ({ id: label.dataset.place ?? label.textContent, box: label.getBoundingClientRect() }));
      return boxes.flatMap(({ id, box }, i) => boxes.slice(i + 1)
        .filter(({ box: other }) => box.left < other.right && box.right > other.left &&
          box.top < other.bottom && box.bottom > other.top)
        .map(other => [id, other.id]));
    });
    assert.deepEqual(overlaps, [], '中文总览的场所、城区和节日标签互不重叠');
    const treeLabel = page.locator('.xmas-tree-label');
    if (await treeLabel.count()) {
      await treeLabel.focus();
      const card = page.locator('#' + await treeLabel.getAttribute('aria-controls'));
      await card.waitFor({ state: 'visible' });
      // 点击名签会飞到近景，另由节日进屋场景覆盖；这里只核对悬停卡。
      await treeLabel.blur();
      await card.waitFor({ state: 'hidden' });
    }

    const vault = page.getByRole('button', { name: '金库', exact: true });
    assert.ok((await vault.boundingBox())?.height >= 24, '场所标注保持地图样式定义的最小点击高度');
    await vault.hover();
    await page.locator('.city-hover strong').filter({ hasText: '金库' }).waitFor();
    assert.equal(await page.evaluate(() => window.__debug.place().hover), 'vault');
    await shot('map-hover');
    const labelBox = await vault.boundingBox();
    const hoverBox = await page.locator('.city-hover').boundingBox();
    assert.ok(hoverBox.y + hoverBox.height < labelBox.y);
    await fixShot(page, '03-venue-hover');
    const district = page.getByRole('button', { name: '港口区', exact: true });
    await district.hover();
    await page.waitForFunction(() => window.__debug.place().hover === 'harbor');
    await fixShot(page, '04-district-hover');
    await page.mouse.move(5, 440);
    await page.waitForFunction(() => window.__debug.place().hover == null);

    const before = (await place(page)).camera;
    await page.getByRole('button', { name: '港口区', exact: true }).click();
    await page.waitForFunction(before => Math.hypot(...window.__debug.place().camera.map((v, i) => v - before[i])) > 100, before);
    for (const id of ['bridge', 'lighthouse']) await visible(page, '.city-pin[data-place=' + id + ']');
    await fixShot(page, '05-district-focus');
    await escape(page);
    await page.getByRole('button', { name: '灯塔', exact: true }).click();
    await page.locator('.city-panel h2').filter({ hasText: '灯塔' }).waitFor();
    assert.equal((await place(page)).route.focus, 'lighthouse');
    await escape(page);

    await page.locator('#aboutBtn').click();
    const about = page.getByRole('dialog', { name: '关于' });
    await about.getByText('Captain@mycndota', { exact: true }).waitFor();
    assert.ok([...chunks].some(path => /\/assets\/about-/.test(path)), 'About 内容按需加载');
    const aboutArt = about.getByRole('button', { name: '查看大图：Night City' });
    await storyImage(page, '08-Night-City');
    await storyShot(page, 'about');
    await aboutArt.click();
    const aboutLightbox = page.getByRole('dialog', { name: '08 · Night City · Arc City Stories' });
    await aboutLightbox.waitFor();
    await escape(page);
    await aboutLightbox.waitFor({ state: 'hidden' });
    await about.waitFor();
    assert.ok(await aboutArt.evaluate(button => button === document.activeElement));
    await shot('about');
    await escape(page);
    await about.waitFor({ state: 'hidden' });
    await page.locator('#aboutBtn').click();
    await about.waitFor();
    await page.mouse.click(8, 8);
    await about.waitFor({ state: 'hidden' });

    broadcastWhale.add(Date.now(), [{ from: whaleAddress(201), to: messengerAddress, amount: 1_200_000 }]);
    const message = page.locator('.city-broadcast-message').filter({
      hasText: /^灯塔 · (?:120 万 USDC 大额转账驶向跨链桥|一笔 120 万 USDC 转账 · 雪橇掠过)$/,
    });
    await message.waitFor();
    // 两倍倍率截取广播周围的画面，输出仍为 1440×900。
    const cdp = await page.context().newCDPSession(page);
    try {
      const { data } = await cdp.send('Page.captureScreenshot', {
        format: 'png', clip: { x: 360, y: 0, width: 720, height: 450, scale: 2 },
      });
      writeFileSync(uxShots + 'broadcast.png', Buffer.from(data, 'base64'));
    } finally { await cdp.detach(); }
    assert.equal(await page.locator('.city-pulse [data-metric=cityEvents] .city-pulse-reading > b').textContent(), '1');
    await page.locator('.city-broadcast-age').filter({ hasText: '刚刚' }).waitFor({ timeout: 12000 });
    await fixShot(page, '06-broadcast-recent');
    await message.click();
    await page.locator('.city-panel h2').filter({ hasText: '灯塔' }).waitFor();
    await page.locator('.city-watch').click();
    await settled(page, 'stadium');
    const back = page.getByRole('button', { name: '← 城市地图', exact: true });
    await back.waitFor();
    await shot('stadium-return');
    const board = page.locator('#board'), scorebar = board.locator('.board-score'), sync = board.locator('#live');
    const overlap = async () => (await scorebar.boundingBox()).y + (await scorebar.boundingBox()).height > (await sync.boundingBox()).y + 1;
    assert.equal(await overlap(), false);
    const soundHint = await page.locator('#soundHint').boundingBox();
    if (soundHint) assert.ok(soundHint.y > (await sync.boundingBox()).y + (await sync.boundingBox()).height);
    await sync.filter({ hasText: /区块 34,919,149/ }).waitFor();
    await fixShot(page, '08-stadium-zh');
    await page.locator('#langBtn').click();
    assert.equal(await overlap(), false);
    await sync.filter({ hasText: /Block 34,919,149/ }).waitFor();
    await fixShot(page, '07-stadium-en');
    await page.locator('#aboutBtn').click();
    const switchNetwork = page.getByRole('link', { name: 'Switch to Arc Testnet' });
    assert.match(await switchNetwork.getAttribute('href'), /net=testnet/);
    assert.equal(await page.locator('#disclaimer').count(), 0);
    await fixShot(page, '09-stadium-about-en');
    await escape(page);
    await page.locator('#langBtn').click();
    await page.locator('#aboutBtn').click();
    await page.getByRole('link', { name: '切换到 Arc 测试网' }).waitFor();
    await fixShot(page, '25-stadium-about-zh');
    await escape(page);
    await back.click();
    await settled(page, 'map');
    assert.equal(new URL(page.url()).searchParams.has('place'), false);
    assert.equal(new URL(page.url()).searchParams.has('focus'), false);
    const recent = page.locator('.city-pin-recent[data-place=stadium]');
    await recent.waitFor();
    assert.equal(await recent.evaluate(pin => pin.getAnimations().length), 0);
    assert.equal(new URL(page.url()).searchParams.get('lang'), 'zh');
  }, { reducedMotion: 'reduce', respond: broadcastWhale.respond });

  await test('灯塔借用城市、往返体育场及五次资源回收', verifyLighthouseTravel);
  const liveWhales = lighthouseMock();
  await test('灯塔实时三档落点、鲸群、图鉴、换班与静音',
    page => verifyLighthouseLive(page, liveWhales), { respond: liveWhales.respond });
  const replayWhales = lighthouseMock();
  await test('灯塔晚进场回放与刷新不持久化',
    page => verifyLighthouseReplay(page, replayWhales), { respond: replayWhales.respond });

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
    await open(page, '?place=stadium&lang=en');
    await visible(page, '#board');
    assert.equal(await page.locator('#webgl-notice').innerText(), 'The 3D view requires WebGL2');
    await page.locator('#city-entry').click();
    await page.getByText('A browser with WebGL2 is required', { exact: true }).waitFor();
    assert.equal(await page.locator('#board').isVisible(), false);
    await page.goBack();
    await visible(page, '#board');
    noCityChunks(chunks);
  }, { webgl2: false });

  await test('手机节日总览：小屋入口、品牌和广播互不遮挡', async page => {
    await open(page, '?place=map&lang=zh&season-date=2026-12-27T12:00:00');
    await settled(page, 'map');
    await visible(page, '#city-house-entry');
    await visible(page, '.city-weather-chip');
    const boxes = await Promise.all(['.city-brand', '#city-house-entry', '#lookupBtn', '.city-broadcast'].map(name => page.locator(name).boundingBox()));
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
      const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
      assert.ok(apart, '界面重叠：' + JSON.stringify([a, b]));
    }
  }, { viewport: phone, isMobile: true, hasTouch: true });

  await test('手机低档预算和底部抽屉', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const guideEntry = page.getByRole('button', { name: '城市新手引导' });
    await guideEntry.waitFor();
    await visible(page, '.city-weather-chip');
    const overviewBrand = await page.locator('.city-brand').boundingBox();
    const overviewBroadcast = await page.locator('.city-broadcast').boundingBox();
    assert.ok(overviewBrand.y + overviewBrand.height <= overviewBroadcast.y, '总览品牌与广播分离');
    await guideEntry.click();
    const guide = page.locator('#city-guide');
    await guide.waitFor();
    const guideRect = await guide.boundingBox();
    assert.ok(guideRect.x >= 0 && guideRect.x + guideRect.width <= phone.width);
    await guide.getByRole('button', { name: '知道了' }).click();
    const { render } = await place(page);
    budget(render, 'low', 150, 150000, '390×844 低档总览');
    assert.ok(render.lod.far >= 15);
    await screenshot(page, 'map-mobile');
    await lendingShot(page, 'map-low');
    await page.getByRole('button', { name: '金融区', exact: true }).click();
    await page.locator('.city-flying').waitFor({ state: 'hidden' });
    await visible(page, '.city-pin[data-place=lending]');
    await lendingShot(page, 'map-low-finance');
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

  for (const query of ['?addr=', '?addr=0x0000000000000000000000000000000000001234&view=full', '?tv',
    '?place=stadium&lang=zh', '?place=stadium&net=testnet', '?capture']) {
    const lookupLink = query.startsWith('?addr=');
    await test('旧链接 ' + query + (lookupLink ? ' 查地址' : ''), async (page, chunks) => {
      const historical = [];
      page.on('request', request => {
        if (!rpcOrigins.has(new URL(request.url()).origin) || request.method() !== 'POST') return;
        const { method, params } = request.postDataJSON();
        if (method === 'eth_getLogs' && params[0]?.address === USDC_NATIVE_LOG) {
          historical.push([new URL(request.url()).origin, Number(params[0].toBlock)]);
        }
      });
      await open(page, query);
      await settled(page, 'stadium');
      await visible(page, '#board');
      await visible(page, '#gl');
      if (query.includes('view=full')) {
        await page.waitForFunction(() => window.__debug.lookup().expanded && window.__debug.lookup().scan?.status === 'done');
        assert.ok(historical.some(([origin, block]) => origin === NETS.mainnet.rpc && block === 20_000));
        assert.ok(historical.some(([origin, block]) => origin !== NETS.mainnet.rpc && block <= 19_980));
      }
      if (query === '?tv') assert.equal(await page.locator('#city-entry').isVisible(), false);
      if (query.endsWith('lang=zh')) assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN');
      if (query.endsWith('net=testnet')) assert.equal((await place(page)).route.params.net, 'testnet');
      if (query === '?capture') assert.equal(await page.locator('#city-entry').count(), 0);
      noCityChunks(chunks);
    }, lookupLink ? { respond: method => ({ eth_blockNumber: '0x4e20', eth_getTransactionCount: '0x1' })[method] } : {});
  }

  await test('首页选择：新用户、直接看球、Esc 层级和偏好', async page => {
    mkdirSync(homeShots, { recursive: true });
    await open(page);
    await settled(page, 'map');
    await visible(page, '.city-pulse');
    await page.waitForFunction(() => window.__debug.feed()?.lastBlock > 0);
    await page.locator('.city-brand-status').getByText('Mainnet live', { exact: true }).waitFor();
    assert.match(await page.locator('.city-brand-status time').textContent(), /^\d{2}:\d{2}$/);
    assert.deepEqual((await place(page)).scenes, { map: 'active' });
    assert.equal(await page.evaluate(() => typeof window.__debug.lookup), 'undefined');
    await page.screenshot({ path: homeShots + 'desktop-home.png' });
    const watch = page.getByRole('button', { name: 'Watch Football' });
    await watch.click();
    await settled(page, 'stadium');
    assert.equal(new URL(page.url()).search, '?place=stadium');
    await visible(page, '#city-entry');
    await page.screenshot({ path: homeShots + 'desktop-stadium.png' });

    await page.locator('#helpBtn').click();
    await escape(page);
    assert.equal(await page.locator('#help').isVisible(), false);
    assert.equal((await place(page)).current, 'stadium');
    await escape(page);
    await settled(page, 'map');
    assert.equal(new URL(page.url()).search, '');
    await page.goBack();
    await settled(page, 'stadium');
    await page.evaluate(() => dispatchEvent(new Event('pagehide')));
    assert.equal(await page.evaluate(() => localStorage.getItem('arc.home')), 'stadium');
    await open(page);
    await settled(page, 'stadium');
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    await page.getByRole('button', { name: '直接看球' }).waitFor();
    await page.locator('.city-brand').getByText('不夜城 ·', { exact: true }).waitFor();
    const brand = await page.locator('.city-brand').boundingBox();
    await page.screenshot({ path: homeShots + 'watch-football.png',
      clip: { x: brand.x - 8, y: brand.y - 8, width: brand.width + 16, height: brand.height + 16 } });
  }, { reducedMotion: 'reduce' });

  await test('首页选择：390 像素进入体育场', async (page, chunks) => {
    await open(page);
    await settled(page, 'stadium');
    await visible(page, '#board');
    noCityChunks(chunks);
  }, { viewport: phone, hasTouch: true, isMobile: true });

  await test('首页选择：启用回滚使用体育场首页和旧地址', async (page, chunks) => {
    await page.addInitScript(() => { window.__e2eHomePlace = 'stadium'; });
    await open(page);
    await settled(page, 'stadium');
    assert.equal(new URL(page.url()).search, '');
    noCityChunks(chunks);
    assert.equal(await page.locator('#city-entry').isVisible(), false);
  }, { reducedMotion: 'reduce' });

  await test('高档地图、历史记录、进场帧预算、Esc、60 秒比赛连续、体育场循环（高档总览）', async (page, chunks) => {
    await open(page, '?place=map&lang=en');
    await settled(page, 'map');
    await visible(page, '.city-pulse');
    const { render } = await place(page);
    budget(render, 'high', 280, 300000, '高档总览');
    assert.ok(render.lod.far >= 15);
    assert.ok([...chunks].some(path => cityChunk.test(path)), '应加载 3D 城市');
    assert.ok(![...chunks].some(path => /\/construction-/.test(path)), '未进入室内时不加载室内分块');
    await screenshot(page, 'map-desktop');
    // 首次进场才创建体育场。再次进场测量已有场景的飞行过渡。
    await enterStadium(page);
    await settled(page, 'stadium');
    await page.goBack();
    await settled(page, 'map');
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
    await enterStadium(page);
    await settled(page, 'stadium');
    const gaps = await page.evaluate(() => window.__cityE2E.entryFrames);
    const maxFrameMs = Math.max(...gaps);
    log('1440×900 体育场进场 rAF', { frames: gaps.length, maxFrameMs });
    assert.ok(gaps.length > 0 && maxFrameMs < 25, '体育场进场单帧须短于 25 ms');

    await page.goBack();
    await settled(page, 'map');
    // 体育场先聚焦再进场，后退回到聚焦体育场的地图（地图是默认场景，URL 省略 place）。
    assert.equal(new URL(page.url()).searchParams.get('focus'), 'stadium');
    assert.ok(new URL(page.url()).searchParams.get('place') !== 'stadium', '后退应回到地图');
    const stadiumSamples = [];
    await page.goForward();
    await settled(page, 'stadium');
    assert.equal(new URL(page.url()).searchParams.get('place'), 'stadium');

    await page.evaluate(() => window.__debug.inject([{
      from: '0x' + '7'.repeat(39) + '1', to: '0x' + '7'.repeat(39) + '3',
      amount: 25, hash: '0x' + 'a'.repeat(64),
    }]));
    await page.locator('#rows .row').first().click();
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
    await enterStadium(page);
    await settled(page, 'stadium');
    const after = await clock();
    const expected = (after.t - before.t) / 1000 * 90 / MATCH_SECONDS;
    log('比赛时钟与动作', { before: before.minute, away: away.minute, after: after.minute, expected, awaySeconds: (away.t - before.t) / 1000, seen: [before.seen, away.seen, after.seen] });
    assert.equal(after.match, before.match);
    // 比赛分钟是整数，起止两端各有取整误差，容差取 1.5。
    assert.ok(away.minute > before.minute && Math.abs(after.minute - before.minute - expected) <= 1.5);
    assert.equal(after.seen, away.seen);
    assert.equal(after.anim, null);
    await escape(page);
    await settled(page, 'map');

    // 独立于长时间离开用例，保留连续十次往返的每一次样本。
    for (let index = 0; index < 10; index++) {
      await enterStadium(page);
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

  await test('地图过渡中再按 Esc 会回总览', async page => {
    await open(page, '?place=fx&lang=zh');
    await settled(page, 'fx');
    await escape(page);
    await page.waitForFunction(() => window.__debug.place().transition?.from === 'fx');
    await escape(page);
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.place().route.focus === null);
    await page.locator('.city-pin:visible').first().waitFor();
    assert.equal(await page.locator('.city-panel').isVisible(), false);
    await fixShot(page, '26-esc-overview');
  });

  await test('汇兑所深链与英文地图', async page => {
    await open(page, '?place=map&focus=fx&lang=en');
    await settled(page, 'map');
    assert.equal((await place(page)).route.focus, 'fx');
    await visible(page, '.city-panel');
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.match(await page.locator('.city-panel h2').textContent(), /Night Exchange/);
    assert.equal(await page.locator('.city-brand h1').textContent(), 'NIGHT CITY');
    const districts = await page.locator('.city-district').allTextContents();
    assert.deepEqual(districts.sort(), ['Civic', 'Financial', 'Harbor', 'Market'].map(name => name + ' District'));
    assert.match(await page.locator('.city-pulse').innerText(), /Block time/);
    await screenshot(page, 'map-fx-en');
    // 钟楼说明也跟随语言。
    await page.locator('.city-heart').click();
    await visible(page, '.city-panel .city-about');
    assert.equal(await page.locator('.city-about').evaluate(details => details.open), false);
    await fixShot(page, '10-clock-summary');
    await page.locator('.city-about summary').click();
    assert.ok(await page.locator('.city-about').getByRole('button', { name: 'Copy address', exact: true }).count());
    await fixShot(page, '11-clock-technical');
    const technical = page.locator('.city-about');
    await technical.getByText('Network status · normal').waitFor();
    assert.match(await technical.innerText(), /0x[0-9a-f]{4}…[0-9a-f]{4}/i);
    assert.doesNotMatch(await technical.innerText(), /0x[0-9a-f]{40}/i);
    await round2Shot(page, 'clock-technical-en');
    await page.locator('#langBtn').click();
    await technical.getByText('网络状态：正常').waitFor();
    await round2Shot(page, 'clock-technical-zh');
  });

  const standalonePost = postMock();
  await test('交互修复：站内街机在独立标签页可玩并返回游戏厅', async page => {
    // 同一浏览器上下文里的独立标签共用夹具日期，真实回放的十分钟窗口才有来信。
    await page.clock.install({ time: new Date('2026-12-07T10:15:10Z') });
    await open(page, '?place=arcade&lang=zh');
    await settled(page, 'arcade');
    const original = page.url();
    const shell = page.locator('[data-venue=arcade]');
    for (const [id, title] of [['niuma', '合成大牛马'], ['sorter', '极速邮差'], ['chain-beat', '链上节拍']]) {
      await marketRows(page, 'arcade').filter({ hasText: title }).click();
      await page.waitForFunction(id => window.__debug.venue('arcade').framed === id, id);
      const [popup] = await Promise.all([
        page.waitForEvent('popup', { timeout: 6000 }),
        shell.getByRole('button', { name: '开始玩 →' }).click(),
      ]);
      await popup.waitForURL(url => url.searchParams.get('play') === id);
      assert.deepEqual(await popup.evaluate(() => [window.opener, document.referrer]), [null, '']);
      await popup.getByRole('heading', { name: title, exact: true }).first().waitFor();
      assert.equal(await popup.locator('#gl, .venue-shell, #lookup').count(), 0);
      const game = id === 'niuma' ? popup.frameLocator('iframe') : popup;
      if (id === 'niuma') {
        await game.getByRole('heading', { name: title, exact: true }).waitFor();
        await game.getByRole('button', { name: /^上班 →/ }).click();
      }
      if (id === 'sorter') await game.locator('.sorter-hud').waitFor();
      if (id === 'chain-beat') {
        await game.getByRole('button', { name: '开始', exact: true }).click();
        await game.getByRole('button', { name: '跳过', exact: true }).waitFor();
      }
      await page.waitForFunction(() => window.__debug.venue('arcade').framed === null);
      assert.equal(page.url(), original);
      assert.equal(await page.locator('.minigame, [data-venue=arcade] .venue-detail').count(), 0);
      await interactionShot(popup, 'game-' + id);
      const closed = popup.waitForEvent('close');
      await popup.getByRole('button', { name: '返回游戏厅', exact: true }).click();
      await closed;
    }
    await interactionShot(page, 'arcade-overview');
  }, { respond: standalonePost.respond, reducedMotion: 'reduce' });

  await test('交互修复：独立游戏结束及浏览器拒绝关闭时可返回', async page => {
    await page.addInitScript(() => { window.close = () => {}; });
    await page.goto(base + '/play.html?play=chain-beat&lang=zh');
    const game = page.locator('dialog.minigame');
    await game.locator('.beat-panel').waitFor();
    assert.equal(await page.title(), 'Chain Beat · Night City');
    await game.getByRole('button', { name: '返回游戏厅', exact: true }).focus();
    await escape(page);
    await game.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: '返回游戏厅', exact: true }).click();
    await settled(page, 'arcade');
    assert.equal(new URL(page.url()).searchParams.get('place'), 'arcade');
  }, { reducedMotion: 'reduce' });

  await test('交互修复：外链街机打开新标签且原页返回内景', async page => {
    const url = 'https://mars-roadster.vercel.app/';
    await page.context().route(url, route => route.fulfill({ body: 'Mars Roadster' }));
    await open(page, '?place=arcade&lang=zh');
    await settled(page, 'arcade');
    const original = page.url();
    await marketRows(page, 'arcade').filter({ hasText: 'Mars Roadster' }).click();
    await page.waitForFunction(() => window.__debug.venue('arcade').framed === 'mars-roadster');
    const [popup] = await Promise.all([
      page.waitForEvent('popup', { timeout: 6000 }),
      page.locator('[data-venue=arcade]').getByRole('button', { name: '去玩 →' }).click(),
    ]);
    await popup.waitForURL(url);
    assert.deepEqual(await popup.evaluate(() => [window.opener, document.referrer]), [null, '']);
    assert.equal(page.url(), original);
    await page.waitForFunction(() => window.__debug.venue('arcade').framed === null, null, { timeout: 6000 });
    assert.equal(await page.locator('[data-venue=arcade] .venue-detail').count(), 0);
    await popup.close();
    await page.evaluate(() => { window.open = () => null; });
    await marketRows(page, 'arcade').filter({ hasText: 'Mars Roadster' }).click();
    await page.locator('[data-venue=arcade]').getByRole('button', { name: '去玩 →' }).click();
    await page.getByText('新标签页被拦截。允许弹窗后请重试。', { exact: true }).waitFor();
    assert.equal(page.url(), original);
  }, { reducedMotion: 'reduce' });

  await test('游戏厅地图、街机动画和离线外链', checkArcade);
  await test('游戏厅内嵌合成大牛马（中英离线）', checkNiuma);
  for (const lang of ['zh', 'en']) {
    const rpc = postMock();
    await test('分拣邮差街机、玩法、预算和退出 ' + lang, (page, chunks) => checkSorter(page, chunks, rpc, lang),
      { respond: rpc.respond, timezoneId: 'UTC' });
  }
  const sorterCompactRpc = postMock();
  await test('分拣邮差 1280×720 开局构图', checkSorterCompact,
    { respond: sorterCompactRpc.respond, timezoneId: 'UTC', viewport: { width: 1280, height: 720 } });
  const sorterRenderRpc = postMock({ at: Date.now() - 30_000 });
  await test('分拣邮差 1440×900 高档帧率观测', checkSorterFrameRate,
    { respond: sorterRenderRpc.respond, reducedMotion: 'no-preference' });
  await test('分拣邮差挂载失败时恢复游戏厅', checkSorterMountFailure, { reducedMotion: 'reduce' });
  const sorterCacheRpc = postMock();
  await test('分拣邮差复用邮局缓存并立即追链', page => checkSorterCache(page, sorterCacheRpc),
    { respond: sorterCacheRpc.respond, timezoneId: 'UTC', reducedMotion: 'reduce' });
  await testBeat({ test, open, settled, budget, log, blockArcadeGamePopups,
    shot: (page, name) => page.screenshot({ path: (interactionShots ?? root + 'log/screens') + '/beat-' + name + '.png' }),
  });
  await testOrbitBlades({ test, open, settled, log });
  await testStreets({ test, open, settled, log });
  await testRemake({ test, open, settled, log, sorterRespond: postMock({ at: Date.now() - 30_000 }).respond });
  await testInteriors({ test, open, settled, focusVenue, log });
  await testBridgeHold({ test, open, settled, log });
  await test('地图标注避让与体育场导览', verifyRound2Map);
  const gallery = galleryMock();
  await test('画廊：市集入口、回填、实时挂画、详情和高档预算',
    (page, chunks) => checkGallery(page, chunks, gallery), { respond: gallery.respond, timezoneId: 'UTC' });

  const agents = agentsMock();
  await test('代理人事务所：市政区入口、回填、实时登记、批量抽屉、交易解剖与高档预算',
    (page, chunks) => checkAgents(page, chunks, agents), {
      respond: agents.respond, respondTransfers: () => ({ items: [], cursor: null }), timezoneId: 'UTC',
    });

  const lending = lendingMock();
  await test('借贷行：金融区入口、回填、实时动作、市场分页、详情和高档预算',
    (page, chunks) => checkLending(page, chunks, lending), { respond: lending.respond, timezoneId: 'UTC' });

  const launchpad = launchpadMock();
  await test('发射台：市集入口、分段回填、实时升空、火箭详情和安静画面',
    (page, chunks) => checkLaunchpad(page, chunks, launchpad), { respond: launchpad.respond, timezoneId: 'UTC' });
  const launchpadCancel = launchpadMock({ holdTransfers: true });
  await test('发射台：离场取消进行中的补读',
    page => checkLaunchpadCancel(page, launchpadCancel), { respond: launchpadCancel.respond, timezoneId: 'UTC' });

  for (const [id, label, topics, start] of [
    ['launchpad', '发射台', launchTopics, launchpadStart],
    ['workshop', '开发者工坊', WORKSHOP_FILTER.topics, Date.UTC(2026, 11, 9, 14, 40)],
  ]) {
    const fixture = id === 'launchpad' ? launchpadMock({ dense: true }) : workshopMock({ empty: true });
    let reads = 0;
    const respond = (method, params) => {
      if (method === 'eth_getLogs' && JSON.stringify(params[0]?.topics) === JSON.stringify(topics) && ++reads === 1) {
        return { error: { code: -32000, message: '离线夹具暂不可用' } };
      }
      return fixture.respond(method, params);
    };
    await test(label + '：回填读取失败后自动恢复', page => checkBackfillRetry(page, id, start, fixture),
      { respond, timezoneId: 'UTC' });
  }

  const lookupLaunchpad = launchpadMock();
  const lookupLending = lendingMock();
  const lookupRpc = venueLookupMock(lookupLaunchpad, lookupLending);
  await test('场所内查地址：发射台、借贷行、合约说明与球场切换',
    page => checkVenueLookup(page, lookupRpc), {
      respond: lookupRpc.respond, respondTransfers: lookupRpc.page, timezoneId: 'UTC',
    });

  const interactionTransfers = query => ({
    items: query.get('dir') === 'in' ? [0, 1].map(i => ({
      id: 'interaction:' + i, hash: '0x' + String(i + 1).repeat(64), block: 250 - i,
      from: ZERO, to: lookupEntryAddress, amountRaw: String((i + 1) * 1000000), kind: 'erc20',
    })) : [],
    cursor: null,
  });
  for (const [id, festive] of [['launchpad'], ['map'], ['stadium'], ['stadium', '2026-12-27T12:00:00']]) {
    await test('交互修复：查地址详情卡可切换、点外关闭并离开 ' + id + (festive ? '（节日）' : ''), async page => {
      await open(page, '?place=' + id + '&lang=zh' + (festive ? '&season-date=' + festive : ''));
      await settled(page, id);
      const panel = page.locator('#lookup');
      const rows = panel.locator('.ledger-row');
      const detail = page.locator('.lookup-tx .venue-detail, #card.lookup-transfer-card');
      const close = panel.locator('.lookup-close');
      const openPanel = async () => {
        await page.locator('#lookupBtn').click();
        const input = panel.locator('.lookup-form input');
        await input.fill(lookupEntryAddress);
        await input.press('Enter');
        await rows.nth(1).waitFor();
      };
      const hitTargets = () => page.evaluate(() => {
        return ['#lookup .lookup-close', '#langBtn', '.venue-shell > button'].map(selector => {
          const element = document.querySelector(selector);
          if (!element) return null;
          const { x, y, width, height } = element.getBoundingClientRect();
          const hit = document.elementFromPoint(x + width / 2, y + height / 2);
          return { selector, hit: hit?.className, inert: !!element.closest('[inert]'),
            reachable: element.contains(hit) };
        });
      });
      await openPanel();
      await rows.nth(0).click();
      await page.waitForFunction(() => document.querySelector('.lookup-tx:not([hidden]), #card:not([hidden])'));
      const hits = await hitTargets();
      for (const hit of hits.filter(Boolean)) assert.ok(hit.reachable, JSON.stringify(hits));
      await detail.waitFor({ timeout: 4000 });
      await interactionShot(page, 'lookup-' + id);
      const hash = () => detail.locator('a[href*="/tx/"]').first().getAttribute('href');
      const first = await hash();
      await detail.locator(id === 'stadium' ? '.eyebrow' : 'h3').click();
      assert.equal(await hash(), first);
      await rows.nth(1).click();
      assert.notEqual(await hash(), first);
      await panel.locator('.lookup-layout h3').click();
      await detail.waitFor({ state: 'hidden' });
      const graph = panel.locator('.pass-map');
      await rows.nth(0).click();
      await graph.click({ position: { x: 8, y: 8 } });
      await detail.waitFor({ state: 'hidden' });
      await rows.nth(0).click();
      const node = panel.locator('.pass-node[data-node="' + lookupEntryAddress + '"]');
      await node.click();
      await detail.waitFor({ state: 'hidden' });
      const graphDetail = panel.locator('.lookup-selection.venue-detail');
      await graphDetail.waitFor();
      await panel.locator('.pass-edge').first().press('Enter');
      await graphDetail.locator('.lookup-transfer').first().waitFor();
      await panel.locator('.lookup-layout h3').click();
      await graphDetail.waitFor({ state: 'hidden' });
      await rows.nth(0).click();
      await page.locator('#langBtn').click();
      await detail.waitFor({ state: 'hidden' });
      await page.locator('#langBtn').click();
      await rows.nth(0).click();
      await close.click();
      await panel.waitFor({ state: 'hidden' });
      await openPanel();
      await rows.nth(0).click();
      if (id === 'launchpad') {
        await page.locator('.venue-shell[data-venue=launchpad] > button').first().click();
        await panel.waitFor({ state: 'hidden' });
        await settled(page, 'map');
      } else {
        await escape(page);
        await detail.waitFor({ state: 'hidden' });
        assert.equal(await panel.isVisible(), true);
        if (id === 'stadium') await escape(page);
        await escape(page);
        await panel.waitFor({ state: 'hidden' });
      }
    }, { respondTransfers: interactionTransfers, reducedMotion: 'reduce' });
  }

  await test('交互修复：手机查地址详情打开时仍可返回城市', async page => {
    await open(page, '?place=launchpad&lang=zh');
    await settled(page, 'launchpad');
    await page.locator('#lookupBtn').click();
    const panel = page.locator('#lookup');
    const input = panel.locator('.lookup-form input');
    await input.fill(lookupEntryAddress);
    await input.press('Enter');
    await panel.locator('.ledger-row').first().click();
    const detail = panel.locator('.lookup-tx .venue-detail');
    await detail.getByText(/^1(?:\.0+)? USDC · 区块/).waitFor({ timeout: 2500 });
    await interactionShot(page, 'lookup-launchpad-mobile');
    await page.locator('.venue-shell[data-venue=launchpad] > button').first().click();
    await panel.waitFor({ state: 'hidden' });
    await settled(page, 'map');
  }, { viewport: phone, respondTransfers: interactionTransfers, reducedMotion: 'reduce' });

  await test('查地址入口：地图按钮、粘贴即查和足迹飞入造币厂', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const entry = page.locator('#lookupBtn');
    const panel = page.locator('#lookup');
    const input = panel.getByPlaceholder('输入或粘贴 0x… 地址');
    const clear = panel.getByRole('button', { name: '清空', exact: true });
    await entry.and(page.getByRole('button', { name: '查地址', exact: true })).waitFor();
    assert.equal(await entry.locator('kbd').innerText(), '/');
    await lookupEntryShot(page, 'map-toolbar');
    assert.equal(await pasteLookup(page, '普通文本'), false);
    await page.locator('#aboutBtn').click();
    await visible(page, 'dialog:modal');
    await page.keyboard.press('/');
    assert.equal(await pasteLookup(page, lookupEntryAddress), false);
    assert.equal(await panel.isVisible(), false);
    await escape(page);
    await page.locator('dialog:modal').waitFor({ state: 'hidden' });
    await entry.click();
    await input.waitFor();
    assert.equal(await clear.isVisible(), false);
    const camera = (await place(page)).camera;
    await page.mouse.move(300, 400);
    await page.mouse.wheel(0, 400);
    assert.deepEqual((await place(page)).camera, camera);
    await page.keyboard.type('/');
    assert.equal(await input.inputValue(), '/');
    assert.equal(await clear.isVisible(), true);
    assert.equal(await pasteLookup(page, lookupEntryAddress), false);
    await escape(page);
    await panel.waitFor({ state: 'hidden' });
    assert.equal((await place(page)).current, 'map');

    await page.keyboard.press('/');
    await input.waitFor();
    await escape(page);
    await panel.waitFor({ state: 'hidden' });
    assert.equal(await pasteLookup(page, ' \n' + lookupEntryAddress + ' '), true);
    await panel.locator('.lookup-address').getByRole('link', { name: shortHex(lookupEntryAddress) }).waitFor();
    const mint = panel.locator('.lookup-footprint').getByRole('button', { name: '造币厂', exact: true });
    await mint.waitFor();
    await lookupEntryShot(page, 'map-lookup');
    await clear.click();
    assert.equal(await input.inputValue(), '');
    assert.equal(await input.evaluate(el => el === document.activeElement), true);
    assert.equal(await clear.isVisible(), false);
    assert.equal(await mint.isVisible(), true);
    await mint.click();
    await panel.waitFor({ state: 'hidden' });
    assert.equal((await place(page)).current, 'map', '应先在地图上飞往造币厂');
    await settled(page, 'mint');
    assert.equal((await place(page)).renderPaused, false);
  }, { respondTransfers: query => ({
    items: query.get('dir') === 'in' ? [{
      id: 'lookup-entry:0', hash: '0x' + '1'.repeat(64), block: 250,
      from: ZERO, to: lookupEntryAddress, amountRaw: '5000000', kind: 'erc20',
    }] : [],
    cursor: null,
  }) });

  const entryCouncil = councilMock();
  await test('查地址入口：场所按钮和快捷键、球场按钮、窄屏与 TV', async page => {
    await page.clock.install({ time: entryCouncil.start + 1000 });
    await open(page, '?place=council&lang=zh');
    await settled(page, 'council');
    const entry = page.locator('#lookupBtn');
    const panel = page.locator('#lookup');
    const input = panel.locator('.lookup-form input');
    await entry.and(page.getByRole('button', { name: '查地址', exact: true })).waitFor();
    await page.waitForFunction(() => window.__debug.venue('council')?.backfill.status === 'ready');
    await lookupEntryShot(page, 'venue-toolbar');
    await entry.click();
    await input.waitFor();
    assert.equal((await place(page)).renderPaused, true);
    await escape(page);
    await panel.waitFor({ state: 'hidden' });
    assert.equal((await place(page)).current, 'council');
    assert.equal((await place(page)).renderPaused, false);
    await page.keyboard.press('/');
    await panel.waitFor({ state: 'visible' });
    await panel.locator('.lookup-close').click();
    await panel.waitFor({ state: 'hidden' });
    assert.equal((await place(page)).current, 'council');
    await page.setViewportSize(phone);
    assert.ok(await entry.locator('svg').isVisible());
    assert.equal(await entry.locator('span').isVisible(), false);
    assert.equal(await entry.locator('kbd').isVisible(), false);
    await page.setViewportSize(desktop);

    await open(page, '?place=stadium&lang=en');
    await settled(page, 'stadium');
    await entry.and(page.getByRole('button', { name: 'Look up address', exact: true })).waitFor();
    await page.setViewportSize({ width: 900, height: 800 });
    const board = await page.locator('#board').boundingBox();
    const tools = await page.locator('#tools').boundingBox();
    assert.ok(board.x + board.width <= tools.x, `球场工具栏左边界 ${tools.x} 应在比分牌右边界 ${board.x + board.width} 之外`);
    await page.setViewportSize(phone);
    assert.equal((await entry.boundingBox()).y, (await page.locator('#helpBtn').boundingBox()).y);
    await page.setViewportSize(desktop);
    await entry.click();
    await panel.getByPlaceholder('Enter or paste a 0x… address').waitFor();
    assert.equal(await panel.evaluate(el => el.classList.contains('venue-lookup')), false);
    await panel.locator('.lookup-close').click();
    await page.keyboard.press('/');
    await panel.waitFor({ state: 'visible' });
    await panel.locator('.lookup-close').click();
    await page.keyboard.press('t');
    assert.equal(await entry.isVisible(), false);
    await page.keyboard.press('/');
    assert.equal(await pasteLookup(page, lookupEntryAddress), false);
    assert.equal(await panel.isVisible(), false);
  }, { reducedMotion: 'reduce', respond: entryCouncil.respond });

  await test('城市新手引导', async page => {
    await page.addInitScript(() => localStorage.setItem('arc-city-hints', 'seen'));
    const imageRequests = [];
    page.on('request', request => {
      if (new URL(request.url()).pathname === '/og-image.jpg') imageRequests.push(request.url());
    });
    await open(page, '?place=map&lang=zh&capture');
    await settled(page, 'map');
    const guide = page.locator('#city-guide');
    const entry = page.locator('.city-guide-entry');
    await guide.getByRole('heading', { name: '你可以这样玩' }).waitFor();
    assert.equal(await page.locator('#city-boot').getAttribute('data-phase'), 'ready');
    assert.equal(await entry.getAttribute('aria-expanded'), 'true');
    await guide.getByRole('heading', { name: 'Arc Express' }).waitFor();
    const guideArt = guide.getByRole('button', { name: '查看大图：Hong Kong' });
    await guideArt.hover();
    await storyImage(page, '01-Hong-Kong');
    assert.equal(await guideArt.locator('img').evaluate(image => getComputedStyle(image).animationName), 'none');
    await storyShot(page, 'guide');
    if (guideShots) await page.screenshot({ path: guideShots + '/guide-zh.png', animations: 'disabled' });
    await guide.getByRole('button', { name: '知道了' }).click();
    await guide.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => localStorage.getItem('arc-city-guide-seen')), 'seen');
    await page.reload();
    await settled(page, 'map');
    await entry.waitFor();
    assert.equal(await guide.isVisible(), false);
    assert.equal(await entry.textContent(), '?');
    await entry.click();
    await guide.waitFor();
    await escape(page);
    await guide.waitFor({ state: 'hidden' });
    assert.equal(await entry.getAttribute('aria-expanded'), 'false');

    const resetGuide = async () => {
      await page.evaluate(() => localStorage.removeItem('arc-city-guide-seen'));
      await page.reload();
      await guide.waitFor();
    };
    const checkRead = async () => {
      await guide.waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => localStorage.getItem('arc-city-guide-seen')), 'seen');
    };

    await resetGuide();
    await page.evaluate(() => window.__debug.rewindSeed(60));
    await page.waitForFunction(() => !document.getElementById('city-rewind-entry').disabled);
    await page.keyboard.press('t');
    const rewind = page.locator('.city-rewind-panel');
    await rewind.waitFor();
    await checkRead();
    await escape(page);
    await rewind.waitFor({ state: 'detached' });

    await resetGuide();
    await page.getByRole('button', { name: '漫游', exact: true }).click();
    const roam = page.locator('.roam-hud');
    await roam.waitFor();
    await checkRead();
    await escape(page);
    await roam.waitFor({ state: 'detached' });

    await resetGuide();
    await page.locator('.city-pin[data-place=cinema]').click();
    const enter = page.locator('.city-panel .city-primary');
    await enter.waitFor();
    await guide.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => localStorage.getItem('arc-city-guide-seen')), null);
    await enter.click();
    await settled(page, 'cinema');
    await checkRead();
    assert.deepEqual(imageRequests, [], '正常浏览总览不加载链接预览图');
  }, { skipCityHints: false, reducedMotion: 'reduce' });

  await test('查地址入口：双语地图新手提示只出现一次', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const hint = page.locator('#city-guide');
    await hint.getByText(/右上角查地址，或直接粘贴地址/).waitFor();
    await lookupEntryShot(page, 'map-lookup-hint');
    await page.locator('#langBtn').click();
    await hint.getByText(/look up an address in the top right/i).waitFor();
    const guideRect = await hint.boundingBox();
    const pulse = await page.locator('.city-pulse').boundingBox();
    assert.ok(guideRect.y + guideRect.height <= pulse.y, '英文引导卡应避开底部活动统计');
    if (guideShots) await page.screenshot({ path: guideShots + '/guide-en.png', animations: 'disabled' });
    const broadcast = await page.locator('.city-broadcast').boundingBox();
    const tools = await page.locator('#tools').boundingBox();
    assert.ok(broadcast.x + broadcast.width <= tools.x, `英文工具栏左边界 ${tools.x} 应在广播右边界 ${broadcast.x + broadcast.width} 之外`);
    await hint.getByRole('button', { name: 'Got it' }).click();
    await hint.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => localStorage.getItem('arc-city-guide-seen')), 'seen');
    await page.reload();
    await settled(page, 'map');
    await hint.waitFor({ state: 'hidden' });
  }, { skipCityHints: false, reducedMotion: 'reduce' });

  await test('查地址入口：无 WebGL 的放映厅仍能打开', async page => {
    await open(page, '?place=cinema&lang=zh');
    await settled(page, 'cinema');
    await visible(page, '.cinema-fallback');
    await page.getByRole('button', { name: '查地址', exact: true }).click();
    await visible(page, '#lookup');
    await escape(page);
    await page.locator('#lookup').waitFor({ state: 'hidden' });
    assert.equal((await place(page)).current, 'cinema');
  }, { webgl2: false });

  await testWatchAddresses(test, open, settled);

  const emptyWorkshop = workshopMock({ empty: true });
  await test('开发者工坊：空回填启动调试，离开时取消补读',
    page => checkWorkshopCancel(page, emptyWorkshop), { respond: emptyWorkshop.respond, timezoneId: 'UTC' });
  const workshop = workshopMock();
  await test('开发者工坊：港口区入口、分段回填、实时装配、机器详情与安静画面',
    (page, chunks) => checkWorkshop(page, chunks, workshop),
    { respond: workshop.respond, respondSourcify: workshop.respondSourcify, timezoneId: 'UTC' });

  const council = councilMock();
  await test('出块议事厅：市政区入口、回填、议事槌、详情和高档预算',
    (page, chunks) => checkCouncil(page, chunks, council), { respond: council.respond, timezoneId: 'UTC' });

  const picking = [
    { id: 'lending', fixture: lendingMock(), points: info => [info.pickPoint], heading: /市场/ },
    { id: 'council', fixture: councilMock(), points: info => info.pickPoints, heading: /^#/ },
    { id: 'exchange', fixture: exchangeMock(), points: info => [info.pickPoint], heading: /\S/ },
    { id: 'workshop', fixture: workshopMock(), points: info => [info.machinePoint], field: '<WorkshopFixture>' },
  ];
  let pickFixture = picking[0].fixture;
  await test('场所拾取反馈：借贷行、议事厅、交易所和开发者工坊', page => verifyVenuePicking(page, picking, fixture => {
    pickFixture = fixture;
  }), {
    respond: (...args) => pickFixture.respond(...args),
    respondSourcify: url => pickFixture.respondSourcify?.(url),
    timezoneId: 'UTC',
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
    for (const selector of ['.city-brand h1', '.city-broadcast', '.city-heart']) await visible(page, selector);
    for (const selector of ['.city-panel', '.city-pulse', '.city-tour', '.city-disclaimer', '#board', '#langBtn', '#aboutBtn']) {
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
  await server?.close();
  log('模拟 RPC 请求，已放行的公网请求为 0', rpcCalls);
  reportBudgetOverages();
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
  const mintAndWithdraw = Object.keys(BRIDGE.events).find(topic => BRIDGE.events[topic].name === 'MintAndWithdraw');
  const logs = [], evidence = [];
  let head = 24_000;
  return {
    releaseEvidence() { head++; logs.push(...evidence.splice(0)); },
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
        if (mint && token === 'USDC' && amount === 250_000) {
          evidence.push({ ...log, address: messenger, logIndex: '0xe', data: log.data + zero.slice(2),
            topics: [mintAndWithdraw, wallet, '0x' + tokens.USDC.slice(2).padStart(64, '0')] });
        }
      });
    },
    respond(method, params) {
      if (method === 'eth_blockNumber') return hex(head);
      if (method !== 'eth_getLogs') return;
      const filter = params[0];
      if (evidence.length && [filter.address].flat().includes(messenger) && Number(filter.toBlock) >= Number(evidence[0].blockNumber)) {
        return { error: { code: -32000, message: '本轮跨链证据尚未返回' } };
      }
      return logs.filter(item => Number(item.blockNumber) >= Number(filter.fromBlock) &&
        Number(item.blockNumber) <= Number(filter.toBlock) &&
        [filter.address].flat().includes(item.address) && (!filter.topics || [filter.topics[0]].flat().includes(item.topics[0])));
    },
  };
}

async function verifyMint(page, rpc) {
  mkdirSync(mintShots, { recursive: true });
  const boundary = Date.parse('2026-12-06T21:50:00Z');
  await page.clock.install({ time: boundary - 120_000 });
  const mint = () => page.evaluate(() => window.__debug.venue('mint'));
  const rows = page.locator('.venue-feed-row');
  const startingReceipts = rpcCalls.eth_getTransactionReceipt ?? 0;
  const detail = page.locator('.venue-detail');
  const numbers = () => page.locator('.venue-scoreboard dd').allTextContents();
  const waitForActions = count => page.waitForFunction(count =>
    window.__debug.venue('mint')?.actions === count, count);
  const now = () => page.evaluate(() => Date.now());
  const enter = () => enterMarket(page, 'mint');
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

  for (const [id, title] of [['press', '冲压机 · 本期'], ['furnace', '熔炉 · 本期'],
    ['bridge', '跨链传送带 · 本期'], ['vault', '金库传送带 · 本期'], ['other', '其他传送带 · 本期']]) {
    await clickFacility(page, 'mint', id);
    await detail.getByRole('heading', { name: title, exact: true }).waitFor();
    await detail.getByText('本时段没有记录', { exact: true }).waitFor();
    await page.locator('.venue-detail-close').click();
  }
  await clickFacility(page, 'mint', 'board');
  await visible(page, '#report[data-venue-report] img');
  await escape(page);
  await clickFacility(page, 'mint', 'dial');
  await visible(page, '.mint-curve');
  await page.getByRole('button', { name: '流水记录', exact: true }).click();

  rpc.add(await now(), [['Mint', 'USDC', 250_000], ['Burn', 'USDC', 125_000], ['Mint', 'EURC', 50_000]]);
  await page.clock.fastForward(6000);
  await waitForActions(3);
  assert.equal(await rows.count(), 3);
  const score = (await numbers()).slice(0, 4);
  assert.deepEqual(score, ['25 万 USDC / 5 万 EURC', '12.5 万 USDC / 0 EURC',
    '+12.5 万 USDC / +5 万 EURC', '+12.5 万 USDC / +5 万 EURC']);
  log('阶段 C 三笔实时流水与记分', { rows: await rows.count(), score });
  await captureTransaction(page, 'mint');

  await rows.filter({ hasText: '+25 万 USDC' }).click();
  assert.equal(await detail.locator('h3').first().textContent(), '铸造详情');
  assert.match(await detail.innerText(), /待识别/);
  rpc.releaseEvidence();
  for (let poll = 0; poll < 3; poll++) await page.clock.fastForward(6500);
  await detail.getByText(/TokenMessengerV2.*日志 #14/).waitFor();
  assert.equal(await detail.locator('dd').nth(1).innerText(), '250,000.000000');
  log('造币厂补发原因', { before: '待识别', after: '跨链入城' });
  assert.deepEqual(await detail.locator('dt').allTextContents(),
    ['类型', '金额', '代币', '接收方', '铸造方', '原因', '零地址转账交叉校验']);
  assert.match(await detail.innerText(), /未知铸造方 #1/);
  assert.match(await detail.innerText(), /跨链入城/);
  assert.match(await detail.innerText(), /一致/);
  assert.doesNotMatch(await detail.innerText(), /log10/);
  await fixShot(page, '12-mint-detail');
  const lookupLinks = await detail.locator('a[href*="addr="]').evaluateAll(links =>
    links.map(link => new URL(link.href).searchParams.get('addr')));
  assert.deepEqual(lookupLinks, ['0x' + '1234'.padStart(40, '0'), '0x' + '4321'.padStart(40, '0')]);
  assert.equal(await detail.locator('a[href*="/tx/"]').count(), 1);
  assert.equal(await detail.locator('a[href*="/block/"]').count(), 1);
  await page.locator('.venue-detail-close').click();
  // 临时硬币与跟随机位都可能经过传送带。等这一批播完再检查固定入口。
  await page.waitForFunction(() => {
    const { queued, effects, coins } = window.__debug.venue('mint').animation;
    return queued === 0 && effects === 0 && coins === 0
      && Math.abs(window.__debug.place().camera[2] - 35.5) < .04;
  });
  await clickFacility(page, 'mint', 'bridge');
  await detail.getByRole('heading', { name: '跨链传送带 · 本期' }).waitFor();
  await interactionShot(page, 'mint-bridge-lane');
  await detail.getByRole('button', { name: /25 万 USDC/ }).click();
  await detail.getByRole('heading', { name: '铸造详情' }).waitFor();
  // 捕获切换时重绘的场景招牌，同时校验详情与累计值。
  const totalsBeforeLanguage = (await mint()).totals;
  const painted = await page.evaluate(() => {
    const context = CanvasRenderingContext2D.prototype;
    const fillText = context.fillText;
    const texts = [];
    context.fillText = function (value, ...args) {
      texts.push(value);
      return fillText.call(this, value, ...args);
    };
    try { document.querySelector('#langBtn').click(); }
    finally { context.fillText = fillText; }
    return texts.includes('PRESS № 1');
  });
  assert.ok(painted, '中英文切换立即重绘冲压机招牌');
  assert.equal(new URL(page.url()).searchParams.get('lang'), 'en');
  assert.match(await detail.locator('h3').first().textContent(), /Mint/i);
  assert.deepEqual((await mint()).totals, totalsBeforeLanguage);
  assert.equal((await mint()).actions, 3);
  await page.locator('#langBtn').evaluate(button => button.click());
  assert.deepEqual((await numbers()).slice(0, 4), score);
  await escape(page);
  assert.equal(await detail.count(), 0);
  assert.equal((await place(page)).current, 'mint');
  await rows.filter({ hasText: '−12.5 万 USDC' }).click();
  assert.equal(await detail.locator('h3').first().textContent(), '销毁详情');
  assert.deepEqual(await detail.locator('dt').allTextContents(),
    ['类型', '金额', '代币', '销毁方', '原因', '零地址转账交叉校验']);
  assert.doesNotMatch(await detail.innerText(), /log10/);
  await escape(page);
  for (let i = 0; i < 8; i++) {
    await rows.nth(i % 3).click();
    await detail.waitFor();
    await escape(page);
  }
  assert.equal((rpcCalls.eth_getTransactionReceipt ?? 0) - startingReceipts, 0);
  log('阶段 C 详情卡', { opened: 10, receipts: 0, lookupLinks: lookupLinks.length, evidenceLog: 14 });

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
  const record = request => { if (!isReportChunk(request.url())) reportRequests.push(request.url()); };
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
  await page.locator('#aboutBtn').evaluate(button => button.click());
  const about = page.getByRole('dialog', { name: '关于' });
  await about.getByText('Captain@mycndota', { exact: true }).waitFor();
  await escape(page);
  await about.waitFor({ state: 'hidden' });
  await visible(page, '#report[data-venue-report]');
  await escape(page);
  assert.equal((await place(page)).current, 'mint');
  await page.clock.resume();

  await rows.filter({ hasText: '+25 万 USDC' }).click();
  await escape(page);
  assert.equal(await detail.count(), 0);
  assert.equal((await place(page)).current, 'mint');
  await map();
  const leftAt = await now(), played = (await mint()).animation.played;
  rpc.add(leftAt, [['Mint', 'USDC', 1000], ['Mint', 'USDC', 2000]]);
  for (let step = 0; step < 5; step++) await page.clock.fastForward(6000);
  assert.equal((await mint()).actions, 3, '离场期间保留现场计数，重进时再补读');
  assert.ok((await now()) - leftAt >= 30_000);
  await enter();
  await waitForActions(5);
  assert.deepEqual((await numbers()).slice(0, 4), ['3,000 USDC / 0 EURC', '0 USDC / 0 EURC',
    '+3,000 USDC / 0 EURC', '+12.8 万 USDC / +5 万 EURC']);
  const reentered = await mint();
  assert.deepEqual(reentered.animation, { played, queued: 0, effects: 0, coins: 0 });
  log('阶段 C 离场入账与重入', { rows: reentered.actions, minted: reentered.shift.totals.USDC.minted,
    elapsed: (await now()) - leftAt, animation: reentered.animation });

  // 15 笔在同一轮进入队列。最后四笔包含被容量上限裁掉的硬币。
  rpc.add(await now(), Array.from({ length: 15 }, (_, index) =>
    [index === 14 ? 'Burn' : 'Mint', 'USDC', 100_000 + index]));
  await page.clock.fastForward(6000);
  await waitForActions(20);
  await rows.filter({ hasText: '−10 万 USDC' }).click();
  const merged = detail.getByRole('list', { name: '连冲合并 4 个动作' });
  assert.equal(await merged.getByRole('button').count(), 4);
  const mergedAmounts = [];
  for (let index = 0; index < 4; index++) {
    await merged.getByRole('button').nth(index).click();
    const fullAmount = await detail.locator('dd').nth(1).innerText();
    assert.match(fullAmount, /^100,01[1-4]\.000000$/);
    mergedAmounts.push(Number(fullAmount.replaceAll(',', '')));
  }
  assert.deepEqual(mergedAmounts.sort((a, b) => a - b), [100_011, 100_012, 100_013, 100_014]);
  log('阶段 C 连冲逐笔原始金额', { members: 4, batch: 15 });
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

function focusMint(page) { return focusVenue(page, 'mint'); }

async function focusVenue(page, id) {
  // 用浏览器同文档历史导航模拟带焦点的深链，保留本页唯一的 WebGL 上下文。
  await page.evaluate(id => {
    const url = new URL(location.href);
    if (url.searchParams.get('focus') === id) return;
    url.searchParams.set('focus', id);
    history.pushState(history.state, '', url);
    dispatchEvent(new PopStateEvent('popstate'));
  }, id);
}

async function enterMint(page, chunks, stadiumSamples) {
  const samples = [];
  await focusMint(page);
  await page.locator('.city-panel h2').filter({ hasText: 'The Mint' }).waitFor();
  assert.ok(![...chunks].some(path => /\/construction-/.test(path)), '聚焦时不加载室内分块');
  for (let index = 0; index < 3; index++) {
    await enterMarket(page, 'mint');
    if (index === 0) {
      budget((await place(page)).render, 'high', 280, 300000, '造币厂车间');
      await screenshot(page, 'mint-interior');
    }
    await escape(page);
    await settled(page, 'map');
    assert.equal((await place(page)).route.focus, null);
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

function bridgeMock() {
  const { logs: sample } = JSON.parse(readFileSync(new URL('./fixtures/city/bridge.json', import.meta.url), 'utf8'));
  const templates = Object.fromEntries(Object.entries(BRIDGE.events).map(([topic, { name }]) =>
    [name, sample.find(log => log.topics[0] === topic)]));
  const mintTopic = Object.entries(REGISTRY.mainnet.events).find(([, name]) => name === 'Mint')[0];
  const logs = [];
  let head = 30_000, serial = 1;
  const hex = n => '0x' + n.toString(16);
  const word = n => n.toString(16).padStart(64, '0');
  const wordHex = n => '0x' + word(n);
  const sender = wordHex(0x1234), recipient = wordHex(0x4321);
  const nonEvm = '0x' + 'ab'.repeat(32);
  const token = templates.DepositForBurn.topics[1];
  const replace = (data, index, value) => data.slice(0, 2 + index * 64) + value + data.slice(2 + (index + 1) * 64);
  function build(name, topics, fields) {
    const template = templates[name];
    let data = template.data;
    for (const [index, value] of fields) data = replace(data, index, typeof value === 'string' ? value.slice(2) : word(value));
    return { ...template, topics: [template.topics[0], ...topics], data };
  }
  return {
    add(at, entries) {
      head++;
      for (const { domain, kind, amount = 5_000_012_345n, finality = 1000, paired = false } of entries) {
        const transactionHash = wordHex(serial++);
        const entry = kind === 'out'
          ? [build('DepositForBurn', [token, sender, wordHex(finality)], [[0, amount], [1, domain === 5 ? nonEvm : recipient], [2, domain]])]
          : kind === 'in' ? [build('MintAndWithdraw', [recipient, token], [[0, amount], [1, 2300]]),
            build('MessageReceived', [wordHex(1), wordHex(9), wordHex(finality)], [[0, domain], [1, sender]])]
          : [build('GatewayBurned', [token, sender, wordHex(9)], [[0, domain], [1, recipient], [3, amount], [4, 12345]])];
        if (paired) entry.push({ address: '0x' + token.slice(-40), topics: [mintTopic, sender, recipient], data: wordHex(amount) });
        logs.push(...entry.map((log, index) => ({ ...log, transactionHash, logIndex: hex(index),
          blockNumber: hex(head), blockTimestamp: hex(Math.floor(at / 1000)), removed: false })));
      }
    },
    respond(method, params) {
      if (method === 'eth_blockNumber') return hex(head);
      if (method !== 'eth_getLogs') return;
      const filter = params[0];
      const addresses = [filter.address].flat();
      return logs.filter(item => Number(item.blockNumber) >= Number(filter.fromBlock) &&
        Number(item.blockNumber) <= Number(filter.toBlock) &&
        addresses.includes(item.address) && (!filter.topics || [filter.topics[0]].flat().includes(item.topics[0])));
    },
  };
}

async function verifyBridge(page, rpc) {
  mkdirSync(bridgeShots, { recursive: true });
  const boundary = Date.parse('2026-12-06T22:00:00Z');
  const reRank = boundary - 600_000;

  await page.addInitScript(start => {
    sessionStorage.setItem('arc-sound', '0');
    const realDate = Date.now.bind(Date);
    let offset = start - realDate();
    Date.now = () => realDate() + offset;
    window.__bridgeSetTime = time => { offset = time - realDate(); };
    // 只在测试资源回收时推进宿主单调时钟，RPC 和帧率采样继续使用真实间隔。
    const realPerformance = performance.now.bind(performance);
    let elapsed = 0;
    performance.now = () => realPerformance() + elapsed;
    window.__bridgeAdvanceHost = ms => { elapsed += ms; };
  }, reRank - 180_000);
  const setTime = time => page.evaluate(time => window.__bridgeSetTime(time), time);
  const debug = () => page.evaluate(() => window.__debug.venue('bridge'));
  const receipts = rpcCalls.eth_getTransactionReceipt ?? 0;
  const row = text => page.locator('.venue-feed-row').filter({ hasText: text }).first();
  const detail = page.locator('.venue-detail');
  const stats = {};
  const snap = async (name, measured) => {
    await page.screenshot({ path: bridgeShots + name + '.png', animations: 'disabled' });
    stats[name] = { ...(await place(page)).render, ...measured };
    writeFileSync(bridgeShots + 'metrics.json', JSON.stringify(stats, null, 2) + '\n');
    return stats[name];
  };
  const waitForTrips = count => page.waitForFunction(n => window.__debug.venue('bridge').totals.trips === n, count);
  const atGate = kind => page.waitForFunction(kind => window.__debug.venue('bridge').vehicles.atGate[kind] > 0, kind);
  const enter = () => enterMarket(page, 'bridge');
  const exit = async () => { await escape(page); await settled(page, 'map'); };
  function measure(load, minSamples) {
    return page.evaluate(({ load, minSamples }) => new Promise((resolve, reject) => {
      let previous, samples = [];
      const watchdog = setTimeout(() => reject(new Error('等待连续帧超时，车辆数 ' + load)), 25_000);
      function tick(now) {
        if (window.__debug.venue('bridge').vehicles.active === load) {
          if (previous != null) samples.push(now - previous);
          previous = now;
        } else {
          previous = undefined;
          samples = [];
        }
        if (samples.length < minSamples) requestAnimationFrame(tick);
        else {
          clearTimeout(watchdog);
          const median = samples.sort((a, b) => a - b)[Math.floor(samples.length / 2)];
          resolve({ active: load, samples: samples.length, frameMedianMs: Math.round(median * 100) / 100 });
        }
      }
      requestAnimationFrame(tick);
    }), { load, minSamples });
  }

  await open(page, '?place=map&lang=zh&capture');
  await settled(page, 'map');
  await snap('map-10-city-overview');
  await focusVenue(page, 'bridge');
  await visible(page, '.city-panel .city-primary');
  await page.waitForTimeout(1900);
  await snap('map-09-bridge-close');
  assert.equal((await place(page)).scenes.stadium, undefined, '跨链桥数据流无需启动体育场');
  await enter();
  await page.waitForFunction(() => window.__debug.venue('bridge').backfill.status === 'ready');
  assert.ok((await debug()).backfill.bytes <= 120_000);
  assert.ok((await debug()).backfill.emptyReason);
  const at = await page.evaluate(() => Date.now());
  assert.match(await page.locator('.venue-scoreboard').innerText(), /— · 暂无样本/);
  await fixShot(page, '14-bridge-empty');
  rpc.add(at, [
    { domain: 0, kind: 'in', finality: 2000, paired: true, amount: 1_234_567_012_345n },
    { domain: 5, kind: 'out' },
  ]);
  await waitForTrips(2);
  await captureTransaction(page, 'bridge');
  assert.deepEqual((await debug()).lanes, [0, 5]);
  const rows = page.locator('.venue-feed-row');
  assert.equal(await rows.count(), 2);
  assert.match(await page.locator('.venue-scoreboard').innerText(), /123\.46 万 USDC/);
  assert.match(await page.locator('.venue-ticker').innerText(), /123\.46 万 USDC/);
  assert.match(await row('Solana').innerText(), /↗.*Solana.*跑车/s);
  assert.match(await row('以太坊').innerText(), /↙.*以太坊.*货车/s);
  await row('以太坊').click();
  const drawer = page.locator('[data-venue=bridge] .venue-drawer');
  assert.equal(await drawer.evaluate(node => getComputedStyle(node).overflowY), 'auto');
  await fixShot(page, '13-bridge-detail');
  assert.match(await detail.innerText(), /铸造 · #2/);
  await escape(page);

  await atGate('sports');
  await snap('02-sports-car');
  await row('Solana').click();
  assert.deepEqual(await detail.locator('dt').allTextContents(),
    ['方向', '协议与车型', '去向链', '金额', '手续费', '发送方', '接收方', '配对记录']);
  assert.match(await detail.innerText(), /5,000\.012345 USDC/);
  assert.equal(await detail.locator('dd').nth(6).locator('code').innerText(), shortHex('0x' + 'ab'.repeat(32)));
  assert.equal(await detail.locator('dd').nth(6).getByRole('button', { name: '复制十六进制值', exact: true }).count(), 1);
  assert.equal(await detail.locator('dd').nth(6).locator('a').count(), 0);
  assert.equal(await detail.locator('dd').nth(5).locator('a[href*="addr="]').count(), 1);
  await snap('06-detail-non-evm');
  await escape(page);
  await page.waitForFunction(() => window.__debug.venue('bridge').vehicles.ramping > 0);
  await snap('04-mint-ramp');
  rpc.add(at, [{ domain: 26, kind: 'van', amount: 1_013_000_930_871n }]);
  await waitForTrips(3);
  assert.match(await row('Arc 本链').innerText(), /↗.*Arc 本链.*运钞车/s);
  await atGate('van');
  await snap('03-cash-van');
  await row('Arc 本链').click();
  assert.match(await detail.innerText(), /Gateway 型 · 运钞车/);
  assert.match(await detail.innerText(), /1,013,000\.930871 USDC/);
  assert.match(await detail.innerText(), /0\.012345 USDC/);
  assert.equal(await detail.locator('a[href*="/tx/"]').count(), 1);
  assert.equal(await detail.locator('a[href*="/block/"]').count(), 1);
  assert.match(await detail.innerText(), /本站只读取 Arc 一侧的记录/);
  await snap('05-detail-evm');
  await escape(page);
  await page.locator('.venue-tabs button').getByText('航线图').click();
  const chart = page.locator('.bridge-routes canvas');
  const pixels = () => chart.evaluate(canvas => canvas.toDataURL());
  const original = await pixels();
  const box = await chart.boundingBox();
  await chart.click({ position: { x: box.width * .5, y: box.height * (310 / 360) } });
  assert.notEqual(await pixels(), original);
  assert.equal(await page.locator('.bridge-route-filters [aria-pressed=true]').innerText(), 'Arc 本链 · 1');
  assert.equal(await rows.count(), 1);
  await snap('07-route-drilldown');
  await escape(page);
  log('跨链桥实时方向、车型、EVM 与非 EVM 详情、航线筛选通过');

  const idle = await measure(0, 30);
  const overview = await snap('01-toll-plaza', idle);
  budget(overview, 'high', 280, 300_000, '跨链桥默认机位');
  assert.ok(idle.frameMedianMs <= 12, '跨链桥默认机位渲染耗时超出 12 ms');

  rpc.add(at, Array.from({ length: 16 }, (_, index) => ({ domain: [1, 2, 3, 6][index % 4], kind: index % 2 ? 'in' : 'out' })));
  await waitForTrips(19);
  assert.deepEqual((await debug()).lanes, [0, 5]);
  await page.waitForFunction(() => window.__debug.venue('bridge').vehicles.crossing.some(car => car.domain === 6 && car.lane === 5 && !car.cleared));
  await setTime(reRank);
  await page.waitForFunction(() => window.__debug.venue('bridge').vehicles.signFlip < 1);
  assert.ok((await debug()).vehicles.crossing.every(car => car.domain !== 6 || car.lane !== 5 || car.cleared));
  await page.waitForFunction(() => window.__debug.venue('bridge').vehicles.signFlip === 1);
  assert.deepEqual((await debug()).lanes, [1, 2, 3, 6, 0]);
  rpc.add(reRank, Array.from({ length: 84 }, (_, index) => ({
    domain: [1, 2, 3, 6, 0, 5, 26][index % 7],
    kind: index % 7 === 6 ? 'van' : index % 2 ? 'out' : 'in', finality: index % 3 ? 1000 : 2000,
  })));
  await waitForTrips(103);
  await page.waitForFunction(() => window.__debug.venue('bridge').vehicles.crossing.some(car => car.domain === 6 && car.lane === 3));
  await page.waitForFunction(() => window.__debug.venue('bridge').vehicles.crossing.some(car => car.domain === 26 && car.lane === 6));
  log('整十分钟翻牌与新车辆按重排后车道行驶', (await debug()).lanes);
  await page.locator('.venue-follow input').uncheck();
  await page.waitForFunction(() => window.__debug.venue('bridge').vehicles.active === 40);
  const loaded = await measure(40, 30);
  assert.equal((await debug()).vehicles.active, 40);
  const full = await snap('11-full-load-40', loaded);
  assert.equal((await debug()).vehicles.active, 40);
  budget(full, 'high', 280, 300_000, '跨链桥满载 40 辆');
  assert.ok(loaded.frameMedianMs <= 16, '满载渲染耗时超出 16 ms');

  assert.equal(await page.locator('.venue-shift-report').count(), 0);
  await setTime(boundary);
  await visible(page, '.venue-shift-report');
  assert.equal((await debug()).period.start, boundary);
  assert.equal((await debug()).totals.trips, 0);
  await page.waitForResponse(response => response.request().method() === 'POST' &&
    response.request().postDataJSON()?.method === 'eth_blockNumber');
  const requests = [];
  const record = request => { if (!isReportChunk(request.url())) requests.push(request.url()); };
  page.on('request', record);
  try {
    await page.locator('.venue-shift-report').evaluate(button => button.click());
    const report = page.locator('#report[data-venue-report] img');
    await report.waitFor();
    assert.deepEqual(await report.evaluate(async img => { await img.decode(); return [img.naturalWidth, img.naturalHeight]; }), [1200, 675]);
    assert.deepEqual(requests, []);
  } finally { page.off('request', record); }
  await snap('08-period-report');
  await escape(page);
  const button = page.locator('#soundBtn');
  assert.equal(await button.getAttribute('aria-pressed'), 'false');
  await button.click();
  await page.waitForFunction(() => window.__debug.audio().running);
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  await button.click();
  assert.equal((await page.evaluate(() => window.__debug.audio())).enabled, false);
  await page.waitForFunction(() => window.__debug.audio().ctx === 'suspended');
  assert.equal(await button.getAttribute('aria-pressed'), 'false');
  log('整点报表无请求，静音开关有效');

  async function expireBridge() {
    await page.evaluate(() => window.__bridgeAdvanceHost(301_000));
    await page.waitForFunction(() => window.__debug.place().scenes.bridge === 'disposed');
    return sampleMemory(page);
  }
  await exit();
  // 报告结束后的地图机位不同，先按待测路线完成一次往返。
  await expireBridge();
  // 飞行路线首次经过的场所外观各上传一次，经过哪些随时序变化；至少往返两次，数量不再变化后才取基线。
  for (let index = 0, before = -1; index < 8; index++) {
    await enter();
    await exit();
    const { geometries } = await sampleMemory(page);
    if (index > 1 && geometries === before) break;
    before = geometries;
  }
  const baseline = await expireBridge();
  for (let index = 0; index < 5; index++) {
    await enter();
    await exit();
  }
  assert.equal((await counters(page)).webgl2, 1);
  const after = await expireBridge();
  // 五次往返若有泄漏会逐次累加；偶发的 1 个几何体差异来自过渡时序，不算泄漏。
  log('跨链桥五次往返资源', { baseline, after });
  assert.ok(after.geometries - baseline.geometries <= 2 && after.geometries >= baseline.geometries - 2, 'geometries 不应随往返累加');
  assert.ok(Math.abs(after.textures - baseline.textures) <= 1, 'textures 不应随往返累加');
  assert.equal((rpcCalls.eth_getTransactionReceipt ?? 0) - receipts, 0);
  log('跨链桥五次往返及挂起到期释放', { webgl2: 1, baseline, after, receipts: 0 });
}

function lighthouseMock(initialHead = 40_000) {
  const logs = [];
  const hex = value => '0x' + value.toString(16);
  const word = value => hex(value).slice(2).padStart(64, '0');
  const topic = address => '0x' + address.slice(2).padStart(64, '0');
  let head = initialHead;
  return {
    add(at, transfers) {
      head++;
      transfers.forEach(({ from, to, amount }, index) => {
        logs.push({
          address: USDC, topics: [TRANSFER_TOPIC, topic(from), topic(to)],
          data: '0x' + word(BigInt(amount) * 1_000_000n), blockNumber: hex(head),
          blockTimestamp: hex(Math.floor(at / 1000)), transactionHash: '0x' + word(head * 100 + index),
          logIndex: hex(index), removed: false,
        });
      });
      return head;
    },
    clear() { logs.length = 0; },
    respond(method, params) {
      if (method === 'eth_blockNumber') return hex(head);
      if (method !== 'eth_getLogs') return;
      const { address, fromBlock, toBlock, topics } = params[0];
      return logs.filter(item => [address].flat().includes(item.address)
        && (!topics || [topics[0]].flat().includes(TRANSFER_TOPIC))
        && Number(item.blockNumber) >= Number(fromBlock) && Number(item.blockNumber) <= Number(toBlock));
    },
  };
}

async function enterLighthouse(page) {
  await focusVenue(page, 'lighthouse');
  await page.locator('.city-panel .city-primary').click();
  await settled(page, 'lighthouse');
  await visible(page, '[data-venue=lighthouse] .venue-scoreboard');
}

async function verifyLighthouseTravel(page) {
  await open(page, '?place=map&focus=lighthouse&lang=en');
  await settled(page, 'map');
  await visible(page, '.city-panel .city-primary');
  // 镜头解除转场锁定后一帧，地图控件会把俯仰角约束到可操作范围。
  const camera = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() =>
    resolve(window.__debug.place().camera))));
  const beforeLighthouse = await camera();
  await page.evaluate(() => { window.__cityE2E.mapHud = document.querySelector('.city-hud'); });
  await enterLighthouse(page);
  assert.equal(await page.locator('.city-pulse').isVisible(), false);
  const debug = await lighthouseDebug(page);
  for (const key of ['watch', 'totals', 'whales', 'replayed', 'render']) assert.ok(key in debug, key);
  assert.ok(Number.isFinite(debug.watch.start), '调试接口应指向实际挂载的灯塔');
  log('灯塔调试接口', { watch: debug.watch, totals: debug.totals, whales: debug.whales, replayed: debug.replayed });
  budget(debug.render, 'high', 300, 350_000, '灯室借用城市的高档默认机位');

  async function returnToMap(before, focus) {
    await settled(page, 'map');
    await visible(page, '.city-pulse');
    assert.ok(await page.evaluate(() => window.__cityE2E.mapHud === document.querySelector('.city-hud')));
    const after = await camera();
    const error = Math.hypot(...after.map((value, index) => value - before[index]));
    assert.ok(error < 1, `${focus} 返回地图后机位偏差 ${error} 米`);
    assert.equal((await place(page)).route.focus, focus);
    return error;
  }

  await escape(page);
  const afterLighthouse = await returnToMap(beforeLighthouse, 'lighthouse');
  await visible(page, '.city-panel .city-primary');
  await escape(page);
  await focusStadium(page);
  const beforeStadium = await camera();
  await page.locator('.city-panel .city-primary').click();
  await settled(page, 'stadium');
  assert.equal(await page.locator('.city-pulse').isVisible(), false);
  await visible(page, '#board');
  await page.goBack();
  const afterStadium = await returnToMap(beforeStadium, 'stadium');

  // 首次进场和体育场往返会预热资源；远景简化后飞行途中的远景版和完整外观只在首次出现时上传，
  // 因此再完整进出灯塔一次，随后以返回地图时的资源数为基线。
  await enterLighthouse(page);
  await escape(page);
  await settled(page, 'map');
  const samples = [await sampleMemory(page)];
  for (let index = 0; index < 5; index++) {
    await enterLighthouse(page);
    await escape(page);
    await settled(page, 'map');
    samples.push(await sampleMemory(page));
  }
  const { webgl2 } = await counters(page);
  assert.equal(webgl2, 1);
  log('地图往返相机误差（米）及 HUD 恢复', { afterLighthouse, afterStadium, webgl2 });
  stableMemory(samples, '灯塔五次往返的地图资源');
}

async function verifyLighthouseLive(page, rpc) {
  const boundary = Date.parse('2026-12-06T22:00:00Z');
  await page.clock.install({ time: boundary - 600_000 });
  await page.addInitScript(() => sessionStorage.setItem('arc-sound', '0'));
  await open(page, '?place=map&focus=lighthouse&lang=zh');
  await enterLighthouse(page);

  const now = () => page.evaluate(() => Date.now());
  const detail = page.locator('.venue-detail');
  const rows = lighthouseRows(page);
  const blue = { from: whaleAddress(0xa001), to: whaleAddress(0xb001), amount: 200_000 };
  const messenger = Object.keys(ROLES.mainnet).find(address => ROLES.mainnet[address].name === 'TokenMessengerV2');
  const cases = [
    { tier: 'blue', landing: 'sea', label: '外海', reason: '双方地址未命中场所，按交易哈希选取海面落点', transfer: blue },
    { tier: 'white', landing: 'bridge', label: '跨链桥', reason: '收款方为 TokenMessengerV2',
      transfer: { from: whaleAddress(0xa002), to: messenger, amount: 1_500_000 } },
    { tier: 'gold', landing: 'mint', label: '造币厂', reason: '付款方为零地址，属于铸造型转账',
      transfer: { from: ZERO, to: whaleAddress(0xb003), amount: 12_000_000 } },
  ];
  const send = async transfers => {
    const at = await now();
    const head = rpc.add(at, transfers);
    await page.clock.fastForward(6500);
    await page.waitForFunction(head => window.__debug.feed()?.lastBlock === head, head);
    return at;
  };

  let firstBlueAt;
  for (const { tier, landing, label, reason, transfer } of cases) {
    const at = await send([transfer]);
    if (tier === 'blue') firstBlueAt = at;
    await page.waitForFunction(({ tier, landing }) => {
      const beam = window.__debug.venue('lighthouse').render.beam;
      return beam.tier === tier && beam.landing === landing && beam.locked;
    }, { tier, landing });
    if (tier === 'white') await captureTransaction(page, 'lighthouse');
    const row = rows.filter({ has: page.locator('.lh-' + tier) });
    assert.equal(await row.locator('small').first().textContent(), label);
    await row.click();
    assert.equal(await detail.locator('section > p').textContent(), reason);
    await escape(page);
    log('灯塔实时光束落点和依据', { tier, landing, label, reason });
  }
  assert.deepEqual((await lighthouseDebug(page)).totals, { blue: 1, white: 1, gold: 1, amountUsd: 13_700_000 });
  assert.equal((await lighthouseDebug(page)).whales, 0);

  await send([blue]);
  const atlas = page.getByRole('button', { name: '鲸鱼图鉴', exact: true });
  async function senderAtlas(occurrences) {
    await atlas.click();
    const entries = page.locator('.lh-atlas-grid button');
    assert.equal(await entries.count(), 2);
    for (const entry of await entries.all()) {
      await entry.click();
      if (!(await page.locator('.lh-atlas-history h3').textContent()).endsWith('…a001')) continue;
      assert.match(await entry.locator('small').textContent(), new RegExp('^' + occurrences + ' 次'));
      const number = await entry.locator('strong').textContent();
      const pattern = await entry.locator('canvas').evaluate(canvas => canvas.toDataURL());
      await escape(page);
      return { number, pattern };
    }
    assert.fail('付款方应有图鉴编号');
  }
  const second = await senderAtlas(2);
  const thirdAt = await send([blue]);
  const spanSeconds = (thirdAt - firstBlueAt) / 1000;
  assert.ok(spanSeconds > 0 && spanSeconds <= 90, '同一付款方和收款方的三笔巨鲸应在 90 秒内');
  const pods = rows.filter({ hasText: '鲸群 · 3 笔' });
  assert.equal(await pods.count(), 1);
  await page.waitForFunction(() => {
    const { type, locked } = window.__debug.venue('lighthouse').render.beam;
    return type === 'pod' && locked;
  });
  await pods.click();
  assert.match(await detail.locator('section > p').textContent(), /同一付款方和收款方.*连续转账 3 笔/);
  assert.equal(await detail.getByRole('list', { name: '鲸群 · 3 笔' }).getByRole('button').count(), 3);
  await escape(page);
  assert.deepEqual(await senderAtlas(3), second);
  log('灯塔鲸群和图鉴', { spanSeconds, podActions: 1, members: 3, number: second.number, stablePattern: true });

  assert.equal(await page.locator('.venue-shift-report').count(), 0);
  assert.equal((await lighthouseDebug(page)).watch.count, 5);
  await page.clock.pauseAt((await now()) + 100);
  await page.clock.setSystemTime(boundary - 50);
  await page.clock.runFor(100);
  const reportButton = page.locator('.venue-shift-report');
  await reportButton.waitFor();
  const shifted = await lighthouseDebug(page);
  assert.equal(shifted.watch.start, boundary);
  assert.equal(shifted.watch.count, 0);
  assert.deepEqual(shifted.totals, { blue: 0, white: 0, gold: 0, amountUsd: 0 });
  const reportRequests = [];
  const record = request => { if (!isReportChunk(request.url())) reportRequests.push(request.url()); };
  page.on('request', record);
  try {
    await reportButton.evaluate(button => button.click());
    const report = page.locator('#report[data-venue-report] img');
    await report.waitFor();
    const image = await report.evaluate(async img => {
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    });
    assert.deepEqual(image, [1200, 675]);
    assert.deepEqual(reportRequests, []);
    log('灯塔整点换班守夜日志', { start: new Date(boundary).toISOString(), previousCount: 5, newCount: 0,
      image, requests: reportRequests.length });
  } finally {
    page.off('request', record);
  }
  await escape(page);
  await page.clock.resume();
  const sound = page.locator('#soundBtn');
  assert.equal(await sound.getAttribute('aria-pressed'), 'false');
  await sound.click();
  await page.waitForFunction(() => window.__debug.audio().ctx === 'running');
  assert.equal(await sound.getAttribute('aria-pressed'), 'true');
  await sound.click();
  await page.waitForFunction(() => {
    const { ctx, enabled } = window.__debug.audio();
    return ctx === 'suspended' && !enabled;
  });
  assert.equal(await sound.getAttribute('aria-pressed'), 'false');
  log('灯塔静音开关', { enabled: (await page.evaluate(() => window.__debug.audio())).enabled, context: (await page.evaluate(() => window.__debug.audio())).ctx });
}

async function verifyLighthouseReplay(page, rpc) {
  await page.clock.install({ time: new Date('2026-12-06T21:50:00Z') });
  await page.addInitScript(() => sessionStorage.setItem('arc-sound', '0'));
  // 从浏览器已加载的入口读取同一个总线，避免绑定打包后的导出名。
  function connectBus() {
    return page.evaluate(async () => {
      const entry = document.querySelector('script[type=module][src]').src;
      const modules = await import(entry);
      const bus = Object.values(modules).find(value =>
        typeof value?.history === 'function' && typeof value.on === 'function' && typeof value.emit === 'function');
      if (!bus) throw new Error('入口模块缺少事件总线');
      window.__cityE2E.bus = bus;
      const beams = window.__cityE2E.beams = [];
      bus.on('lighthouse:sound', tier => beams.push(tier));
    });
  }
  function storage() {
    return page.evaluate(async () => ({
      local: Object.entries(localStorage).filter(([key]) => key !== 'arc.home').sort(),
      databases: await indexedDB.databases(),
    }));
  }

  await open(page, '?place=map&focus=lighthouse&lang=zh');
  await settled(page, 'map');
  await connectBus();
  await page.waitForFunction(() => window.__debug.feed()?.lastBlock === 40_000);
  const baseline = await storage();
  const head = rpc.add(await page.evaluate(() => Date.now()), Array.from({ length: 5 }, (_, index) =>
    ({ from: whaleAddress(0xa100 + index), to: whaleAddress(0xb100 + index), amount: 200_000 + index })));
  await page.clock.fastForward(6500);
  await page.waitForFunction(head => window.__debug.feed()?.lastBlock === head, head);
  assert.equal(await page.evaluate(() => window.__cityE2E.bus.history({ kinds: ['whale'] }).length), 5);
  // 地图上真实发生的五次照射先播完，再检查进灯室时是否重新触发。
  for (let index = 0; index < 6; index++) await page.clock.fastForward(6000);
  assert.equal(await page.evaluate(() => window.__cityE2E.beams.length), 5);
  await enterLighthouse(page);
  await page.clock.fastForward(6500);
  const { replayed, render: { beam } } = await lighthouseDebug(page);
  assert.equal(await lighthouseRows(page).count(), 5);
  assert.ok(replayed >= 5);
  assert.equal(beam.type, 'cruise');
  assert.equal(beam.locked, false);
  const extraBeams = await page.evaluate(() => window.__cityE2E.beams.length - 5);
  assert.equal(extraBeams, 0);
  log('灯塔晚进场回放', { rows: 5, replayed, extraBeams, beam: beam.type });
  // 首次进场可以写一条布景提示偏好，链上回放和鲸群数据仍不得落盘。
  const withHintPreference = {
    ...baseline, local: [...baseline.local, ['arc-venue-ambient-hint', 'seen']].sort(),
  };
  assert.deepEqual(await storage(), withHintPreference);

  rpc.clear();
  await page.reload({ waitUntil: 'load' });
  await settled(page, 'lighthouse');
  await connectBus();
  const history = await page.evaluate(() => window.__cityE2E.bus.history());
  assert.deepEqual(history, []);
  assert.equal(await lighthouseRows(page).count(), 0);
  assert.equal((await lighthouseDebug(page)).replayed, 0);
  const persisted = await storage();
  assert.deepEqual(persisted, withHintPreference);
  assert.deepEqual(persisted.databases, []);
  log('灯塔刷新只保留界面偏好', { retained: history.length, rows: 0, preferencesAdded: 1, indexedDB: persisted.databases.length });
}

function vendingMock({ limit } = {}) {
  const { logs: [authorization, , transfer] } = JSON.parse(readFileSync(
    new URL('./fixtures/city/x402.json', import.meta.url), 'utf8'));
  const hex = n => '0x' + n.toString(16);
  const word = n => '0x' + n.toString(16).padStart(64, '0');
  const topic = address => '0x' + address.slice(2).padStart(64, '0');
  const payer = '0x' + authorization.topics[1].slice(-40);
  const payee = '0x' + transfer.topics[2].slice(-40);
  const runner = whaleAddress(0x444);
  const authTopic = authorization.topics[0];
  const logs = [], backfill = [], runnerReads = [];
  let head = Number(authorization.blockNumber) - 1;
  function sale(at, block, index, options = {}) {
    const from = topic(options.payer ?? payer), to = topic(options.payee ?? payee);
    const transactionHash = options.sample ? authorization.transactionHash : word(block * 1000 + index);
    const stamp = { transactionHash, blockNumber: hex(block), blockTimestamp: hex(Math.floor(at / 1000)) };
    logs.push({ ...authorization, ...stamp, logIndex: hex(index * 2),
      topics: [authTopic, from, options.sample ? authorization.topics[2] : word(block * 200 + index)] });
    logs.push({ ...transfer, ...stamp, logIndex: hex(index * 2 + 1),
      data: options.sample ? transfer.data : word(options.amount ?? 8500), topics: [TRANSFER_TOPIC, from, to] });
    return transactionHash;
  }
  if (limit) {
    const at = Date.parse('2026-12-06T21:40:00Z');
    // 放在首次全城轮询窗口之前，使这批样本只通过场所回填进入。
    for (let i = 0; i < 51; i++) sale(at, head - 40, i, { payer: whaleAddress(0x500 + i) });
  }
  return {
    get head() { return head; },
    payer, payee, runner, runnerReads, backfill,
    add(at, options) {
      head++;
      return options.map((row, index) => sale(at, head, index, row));
    },
    respond(method, params) {
      if (method === 'eth_blockNumber') return hex(head);
      if (method === 'eth_getTransactionByHash') {
        runnerReads.push(params[0]);
        return { hash: params[0], from: runner };
      }
      if (method !== 'eth_getLogs') return;
      const filter = params[0], addresses = [filter.address].flat();
      const historic = filter.address === USDC && Number(filter.toBlock) - Number(filter.fromBlock) > 60;
      const matches = logs.filter(item => Number(item.blockNumber) >= Number(filter.fromBlock) &&
        Number(item.blockNumber) <= Number(filter.toBlock) && addresses.includes(item.address) &&
        (filter.topics ?? []).every((choice, index) => choice == null || [choice].flat().includes(item.topics[index])));
      if (historic) {
        backfill.push(filter);
        if (limit === 'bytes' && backfill.length === 2) {
          return Array.from({ length: 180 }, () => matches[0]);
        }
      }
      return matches;
    },
  };
}

async function vendingClock(page) {
  await page.addInitScript(start => {
    sessionStorage.setItem('arc-sound', '0');
    localStorage.setItem('arc-mint-camera-follow', '1');
    const realNow = Date.now.bind(Date);
    const hostNow = performance.now.bind(performance);
    let offset = start - realNow(), hostOffset = 0;
    Date.now = () => realNow() + offset;
    performance.now = () => hostNow() + hostOffset;
    window.__cityE2E.vendingTime = now => { offset = now - realNow(); };
    window.__cityE2E.expireVending = () => { hostOffset += 301_000; };
  }, Date.parse('2026-12-06T21:41:00Z'));
}

function assertVendingBackfill({ status, requests, bytes }) {
  assert.equal(status, 'ready');
  assert.ok(Number.isInteger(requests) && requests > 0 && requests <= 6);
  assert.ok(Number.isFinite(bytes) && bytes > 0 && bytes <= 80_000);
}

async function verifyVendingLimit(page, rpc, limit) {
  await vendingClock(page);
  await open(page, '?place=vending&lang=zh');
  await settled(page, 'vending');
  await vendingReady(page);
  const { backfill, animation } = await vendingDebug(page);
  assertVendingBackfill(backfill);
  assert.equal(backfill.incomplete, true);
  const headReads = backfill.requests - rpc.backfill.length;
  assert.ok(headReads === 0 || headReads === 1, '可复用已知链头，未知时只查一次');
  if (limit === 'requests') {
    assert.equal(backfill.requests, 6);
    const sales = (5 - headReads) * 10;
    assert.equal(backfill.events, sales);
    assert.equal(await vendingRows(page).count(), sales);
  } else {
    assert.equal(backfill.bytes, 80_000);
    assert.equal(backfill.requests, 2 + headReads);
    assert.equal(backfill.events, 0);
    assert.equal(await vendingRows(page).count(), 0);
    assert.equal(animation.active, 0);
  }
  assert.equal(backfill.requests, 1 + rpc.backfill.length);
  assert.equal(animation.played, 0);
  assert.equal(await page.locator('[data-venue=vending] .venue-feed-notice').count(), 0);
  log('售货机巷回填上限 ' + limit, backfill);
}

async function verifyVending(page, rpc) {
  mkdirSync(vendingShots, { recursive: true });
  await vendingClock(page);
  const boundary = Date.parse('2026-12-06T22:00:00Z');
  const rankAt = boundary - 600_000;
  const second = whaleAddress((8n << 156n) + 0x191n);
  const third = whaleAddress((8n << 156n) + 0x192n);
  const other = whaleAddress((8n << 156n) + 0x193n);
  const selected = page.locator('.venue-detail');
  const follow = page.getByRole('checkbox', { name: '镜头跟随' });
  const setTime = time => page.evaluate(time => window.__cityE2E.vendingTime(time), time);
  const waitHead = () => page.waitForFunction(head => window.__debug.feed()?.lastBlock === head, rpc.head);
  const waitSales = n => page.waitForFunction(n => window.__debug.venue('vending').totals.sales === n, n);
  const enter = () => enterMarket(page, 'vending');
  const exit = async () => {
    await page.getByRole('button', { name: '← 返回城市' }).click();
    await settled(page, 'map');
  };
  const shot = name => page.screenshot({ path: vendingShots + name + '.png', animations: 'disabled' });
  const add = async options => rpc.add(await page.evaluate(() => Date.now()), options);
  const measured = {};
  const tally = method => rpcCalls[method] ?? 0;
  const initialReceipts = tally('eth_getTransactionReceipt');
  const initialRunnerReads = tally('eth_getTransactionByHash');

  async function measure(label, minCustomers, count) {
    measured[label] = await page.evaluate(({ minCustomers, count }) => new Promise((resolve, reject) => {
      let prior, samples = [];
      const read = () => window.__debug.venue('vending');
      const timeout = setTimeout(() => reject(new Error('售货机巷帧采样超时')), 15_000);
      function frame(now) {
        if (read().animation.active >= minCustomers) {
          if (prior !== undefined) samples.push(now - prior);
          prior = now;
        } else {
          prior = undefined;
          samples = [];
        }
        if (samples.length < count) return requestAnimationFrame(frame);
        clearTimeout(timeout);
        const { animation, render } = read();
        samples.sort((a, b) => a - b);
        resolve({ samples: samples.length, medianMs: Math.round(samples[Math.floor(samples.length / 2)] * 100) / 100,
          calls: render.calls, triangles: render.triangles, customers: animation.active, quality: render.quality });
      }
      requestAnimationFrame(frame);
    }), { minCustomers, count });
    const result = measured[label];
    budget(result, 'high', 220, 250_000, '售货机巷 ' + label);
    assert.ok(result.triangles >= 80_000, '默认机位缺少场景细节');
    assert.ok(result.medianMs <= 12, '帧时间中位数超过 12 ms');
  }

  await open(page, '?place=map&focus=vending&lang=zh&capture');
  await settled(page, 'map');
  await visible(page, '.city-panel .city-primary');
  await waitHead();
  await add([{ sample: true }, { payee: second }, { payee: third }]);
  await waitHead();
  await shot('09-map-sign');
  await enter();
  await vendingReady(page);
  let debug = await vendingDebug(page);
  assert.equal(debug.replayed, 3);
  assert.equal(await vendingRows(page).count(), 3);
  assert.deepEqual([debug.animation.active, debug.animation.queued, debug.animation.played], [0, 0, 0]);
  assertVendingBackfill(debug.backfill);
  assert.equal(debug.backfill.incomplete, false);
  assert.equal(debug.backfill.requests, rpc.backfill.length);
  assert.equal(debug.totals.sales, 3, '总线留存和历史回填共用去重状态');
  measured.backfill = debug.backfill;
  assert.match(await page.locator('.venue-scoreboard').innerText(), /售货机巷 · 第 \d+ 时段/);
  const machineTab = page.locator('.vd-machine-details');
  for (const id of [0, 1, 2, 3]) {
    await clickFacility(page, 'vending', id, 'machinePoints');
    await machineTab.waitFor();
    assert.equal(await machineTab.locator('nav button').nth(id).getAttribute('aria-pressed'), 'true');
  }
  await machineTab.getByText('本期还没有售出', { exact: true }).waitFor();
  await clickFacility(page, 'vending', 0, 'machinePoints');
  await page.getByRole('button', { name: '交易流水' }).click();
  await shot('01-overview');
  await measure('idle', 0, 100);

  await add([{}]);
  await waitSales(4);
  await page.waitForFunction(() => window.__debug.venue('vending').animation.active > 0);
  assert.equal((await vendingDebug(page)).animation.regulars, 0);
  const [fifth] = await add([{ amount: 6000 }]);
  await waitSales(5);
  await page.waitForFunction(() => {
    const { regulars, dispensing } = window.__debug.venue('vending').animation;
    return regulars > 0 && dispensing[0];
  });
  await shot('04-regular');
  await captureTransaction(page, 'vending');
  assert.equal(tally('eth_getTransactionReceipt'), initialReceipts);
  assert.equal(tally('eth_getTransactionByHash'), initialRunnerReads);

  const row = page.locator('li[data-action^="' + fifth + ':"] button');
  await row.click();
  await selected.waitFor();
  assert.match(await selected.innerText(), /熟客（第 5 次）/);
  assert.match(await selected.innerText(), /EIP-3009 授权代付，常见于 x402/);
  await selected.getByText(shortHex(rpc.runner), { exact: true }).waitFor();
  await page.locator('.venue-detail-close').click();
  await row.click();
  await selected.getByText(shortHex(rpc.runner), { exact: true }).waitFor();
  assert.equal((await vendingDebug(page)).runnerCache, 1);
  assert.deepEqual(rpc.runnerReads, [fifth]);
  await page.locator('.venue-detail-close').click();

  await follow.uncheck();
  await add(Array.from({ length: 7 }, (_, i) => ({ payer: whaleAddress(0x620 + i), amount: i % 2 ? 6000 : 8500 })));
  await waitSales(12);
  assert.equal((await vendingDebug(page)).machines[0].queue, 1);
  await page.waitForFunction(() => window.__debug.venue('vending').animation.line === 1);
  await add([{}, {}, {}, {}, {}, {}, {}]);
  await waitSales(19);
  assert.equal((await vendingDebug(page)).machines[0].queue, 6);
  await page.waitForFunction(() => window.__debug.venue('vending').animation.line === 6);
  await shot('03-queue');
  await follow.check();
  await page.waitForFunction(() => window.__debug.venue('vending').animation.dispensing[0]);
  await shot('02-dispensing');
  await row.evaluate(button => button.click());
  await selected.getByText(shortHex(rpc.runner), { exact: true }).waitFor();
  await shot('05-transaction');
  await fixShot(page, '15-vending-detail');
  await page.locator('.venue-detail-close').click();
  await page.getByRole('button', { name: '机器详情' }).click();
  const firstMachine = page.locator('.vd-machine-details');
  assert.equal(await firstMachine.locator('.vd-address').innerText(), shortHex(rpc.payee));
  assert.ok(await firstMachine.locator('meter').count() >= 2);
  await shot('06-machine');
  await page.getByRole('button', { name: '交易流水' }).click();

  await add(Array.from({ length: 19 }, (_, i) => ({ payer: whaleAddress(0x780 + i), payee: second, amount: 9500 })));
  await waitSales(38);
  const before = (await vendingDebug(page)).machines.slice(0, 2).map(({ queue, ...machine }) => machine);
  assert.deepEqual(before.map(machine => machine.payee), [rpc.payee, second]);
  await setTime(rankAt);
  await page.waitForFunction(payee => window.__debug.venue('vending').assignment[0] === payee, second);
  const after = (await vendingDebug(page)).machines.slice(0, 2).map(({ queue, ...machine }) => machine);
  assert.deepEqual(after, before.toReversed());
  await page.getByRole('button', { name: '机器详情' }).click();
  assert.equal(await firstMachine.locator('.vd-address').innerText(), shortHex(second));
  assert.equal(await firstMachine.locator('.venue-feed-row').filter({ hasText: '0.0095 USDC' }).count(), 3);
  await page.getByRole('button', { name: '交易流水' }).click();

  await setTime(rankAt + 360_000);
  await page.waitForFunction(() => window.__debug.venue('vending').animation.active === 0);
  await shot('08-idle');
  await follow.uncheck();
  await add(Array.from({ length: 20 }, (_, i) => ({
    payee: [second, rpc.payee, third, other][i % 4], payer: whaleAddress(0x900 + i),
    amount: [9500, 6000, 8500][i % 3],
  })));
  await waitSales(58);
  await page.waitForFunction(() => window.__debug.venue('vending').animation.uniqueCustomers === 12);
  // 略抬高取景点，便于区分前后两排顾客。
  await page.mouse.move(640, 710);
  await page.mouse.down();
  try {
    await page.mouse.move(640, 620);
    await shot('10-twelve-customers');
    assert.equal((await vendingDebug(page)).animation.uniqueCustomers, 12);
  } finally { await page.mouse.up(); }
  await measure('crowd', 12, 35);
  assert.equal(tally('eth_getTransactionByHash') - initialRunnerReads, 1);
  assert.equal(tally('eth_getTransactionReceipt'), initialReceipts);

  // 用第一台机器的最后一次出货锁定与阶段 B 一致的跟随机位。
  await page.waitForFunction(() => {
    const { active, queued } = window.__debug.venue('vending').animation;
    return active === 0 && queued === 0;
  });
  await follow.check();
  await add([{ payee: second, payer: whaleAddress(0xa00), amount: 9500 }]);
  await waitSales(59);
  await page.waitForFunction(() => window.__debug.venue('vending').animation.dispensing[0]);
  await setTime(boundary);
  const receipt = page.locator('.venue-shift-report');
  await receipt.waitFor();
  debug = await vendingDebug(page);
  assert.equal(debug.period.start, boundary);
  assert.equal(debug.totals.sales, 0);
  assert.equal(debug.receipts.at(-1).sales, 59);
  // 在打开报告的同一次调用中记录读取，避开整点切时触发的常驻轮询。
  const reportRequests = await receipt.evaluate(button => {
    const requests = [], fetch = window.fetch;
    window.fetch = (input, ...args) => {
      requests.push(String(input?.url ?? input));
      return fetch(input, ...args);
    };
    try { button.click(); } finally { window.fetch = fetch; }
    return requests;
  });
  const report = page.locator('#report[data-venue-report] img');
  await report.waitFor();
  assert.deepEqual(await report.evaluate(async image => {
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  }), [1200, 675]);
  assert.deepEqual(reportRequests, []);
  await shot('07-receipt');
  await escape(page);
  const sound = page.locator('#soundBtn');
  assert.equal(await sound.getAttribute('aria-pressed'), 'false');
  await sound.click();
  await page.waitForFunction(() => window.__debug.audio().running);
  assert.equal(await sound.getAttribute('aria-pressed'), 'true');
  await sound.click();
  await page.waitForFunction(() => {
    const { enabled, ctx } = window.__debug.audio();
    return !enabled && ctx === 'suspended';
  });

  async function releaseVending() {
    await page.evaluate(() => window.__cityE2E.expireVending());
    await page.waitForFunction(() => window.__debug.place().scenes.vending === 'disposed');
    return sampleMemory(page);
  }
  await exit();
  const baseline = await releaseVending();
  const samples = [baseline];
  for (let i = 0; i < 5; i++) {
    await enter();
    await exit();
    samples.push(await releaseVending());
  }
  stableMemory(samples, '售货机巷五次进出并释放资源');
  assert.equal((await counters(page)).webgl2, 1);
  assert.deepEqual(rpc.runnerReads, [fifth]);
  measured.runnerReads = rpc.runnerReads.length;
  measured.memory = samples.map(({ geometries, textures }) => ({ geometries, textures }));
  writeFileSync(vendingShots + 'render-stats.json', JSON.stringify(measured, null, 2) + '\n');
}

function fxMock({ historical = false } = {}) {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/city/fx-lifecycle.json', import.meta.url)));
  const registry = REGISTRY.mainnet;
  const topic = name => Object.keys(registry.events).find(key => registry.events[key] === name);
  const escrow = Object.keys(registry.contracts).find(address => registry.contracts[address].role === 'fx');
  const eurc = Object.keys(registry.contracts).find(address => registry.contracts[address].role === 'eurc');
  const hex = n => '0x' + n.toString(16);
  const word = n => '0x' + n.toString(16).padStart(64, '0');
  const template = (name, id) => fixture.logs.find(log => log.topics[0] === topic(name) && Number(log.topics[1]) === id);
  const logs = historical ? fixture.logs.slice() : [];
  const firstL0 = [];
  let head = fixture.head, sequence = 0;
  const initialHead = head;
  function push(at, entries) {
    head++;
    logs.push(...entries.map((log, index) => ({ ...log, blockNumber: hex(head), logIndex: hex(index),
      blockTimestamp: hex(Math.floor(at / 1000)) })));
    return head;
  }
  function transaction(at, name, id, omit) {
    const { transactionHash } = template(name, id);
    return push(at, fixture.logs.filter(log => log.transactionHash === transactionHash && log.topics[0] !== topic(omit)));
  }
  return {
    get head() { return head; },
    firstL0, template, transaction,
    historicalTime: Math.max(...fixture.logs.map(log => Number(log.blockTimestamp))) * 1000 + 20_000,
    batch(at, ids) {
      const source = template('TakerFunded', 7590);
      const transactionHash = word(++sequence + 0xf000);
      return push(at, ids.map(id => ({ ...source, transactionHash, topics: [source.topics[0], word(id), source.topics[2]] })));
    },
    delegate(at, id) {
      const source = template('MakerFunded', 7590);
      return push(at, [{ ...source, transactionHash: word(++sequence + 0xf000),
        topics: [topic('MakerDelegateFunded'), word(id), source.topics[2], word(0xd313)], data: '0x' }]);
    },
    lanterns(at, amounts) {
      return push(at, amounts.map(amount => ({ address: eurc, transactionHash: word(++sequence + 0xf000),
        topics: [TRANSFER_TOPIC, word(0x1234), word(0x5678)], data: word(BigInt(amount) * 1_000_000n) })));
    },
    respond(method, params) {
      if (method === 'eth_blockNumber') return hex(head);
      if (method !== 'eth_getLogs') return;
      const filter = params[0];
      const addresses = [filter.address].flat();
      if (Number(filter.toBlock) === initialHead && Array.isArray(filter.topics?.[0]) &&
        addresses.some(address => address === escrow || address === eurc || address === USDC)) firstL0.push(filter);
      // 保留最近一小时回放用例中的日志只能经过地图的 L0 推送。
      if (!historical && !Array.isArray(filter.topics?.[0])) return [];
      return logs.filter(log => addresses.includes(log.address) && Number(log.blockNumber) >= Number(filter.fromBlock) &&
        Number(log.blockNumber) <= Number(filter.toBlock) &&
        (filter.topics ?? []).every((choice, i) => choice == null || [choice].flat().includes(log.topics[i])));
    },
  };
}


async function fxClock(page, start = fxBoundary - 30 * 60_000) {
  await page.addInitScript(start => {
    sessionStorage.setItem('arc-sound', '0');
    const realDate = Date.now.bind(Date), realPerformance = performance.now.bind(performance);
    let offset = start - realDate(), hostOffset = 0;
    Date.now = () => realDate() + offset;
    performance.now = () => realPerformance() + hostOffset;
    window.__cityE2E.fxTime = time => { offset = time - realDate(); };
    window.__cityE2E.expireFx = () => { hostOffset += 301_000; };
  }, start);
}

async function verifyFx(page, rpc) {
  mkdirSync(fxShots, { recursive: true });
  await fxClock(page);
  const receipts = rpcCalls.eth_getTransactionReceipt ?? 0;
  const now = () => page.evaluate(() => Date.now());
  const detail = page.locator('[data-venue=fx] .venue-detail');
  const enter = () => enterMarket(page, 'fx');
  const exit = async () => { await escape(page); await settled(page, 'map'); };
  const show = id => fxRows(page).filter({ hasText: '成交 #' + id }).click();
  const waitCard = (id, stage) => page.waitForFunction(([id, stage]) => {
    const { animation } = window.__debug.venue('fx');
    return animation.card === String(id) && animation.counter === stage;
  }, [id, stage]);
  const stage = async (name, counter) => {
    rpc.transaction(await now(), name, 7590);
    await waitCard(7590, counter);
  };
  const measure = async (label, expectedLanterns) => {
    const result = await page.evaluate(expected => new Promise((resolve, reject) => {
      const samples = [];
      let previous, calls = 0, triangles = 0;
      const watchdog = setTimeout(() => reject(new Error('汇兑所连续帧采样超时')), 12_000);
      function frame(time) {
        const current = window.__debug.venue('fx');
        if (current.animation.lanterns !== expected) {
          previous = undefined;
          samples.length = calls = triangles = 0;
        } else {
          if (previous != null) samples.push(time - previous);
          previous = time;
          calls = Math.max(calls, current.render.calls);
          triangles = Math.max(triangles, current.render.triangles);
        }
        if (samples.length < 120) return requestAnimationFrame(frame);
        clearTimeout(watchdog);
        samples.sort((a, b) => a - b);
        resolve({ ...current.render, calls, triangles, samples: samples.length,
          medianMs: (samples[59] + samples[60]) / 2, p95Ms: samples[113] });
      }
      requestAnimationFrame(frame);
    }), expectedLanterns);
    budget(result, 'high', 280, 300_000, '汇兑所 ' + label);
    assert.ok(result.medianMs <= 12, label + ' 帧时间中位数超出 12 ms');
    return result;
  };

  await open(page, '?place=map&focus=fx&lang=zh');
  await settled(page, 'map');
  await fxHead(page, rpc);
  await fxShot(page, '10-map-sign');
  assert.equal(rpc.firstL0.length, 1, '首批 L0 不应拆分');
  assert.equal(rpc.firstL0[0].topics[0].length, 10);
  assert.equal(new Set(rpc.firstL0[0].topics[0]).size, 10);
  await enter();
  await page.waitForFunction(() => window.__debug.venue('fx')?.backfill.status === 'ready');
  const { backfill } = await fxDebug(page);
  assert.ok(backfill.requests > 0 && backfill.requests <= 12 && backfill.bytes > 0 && backfill.bytes <= 80_000);
  assert.equal(backfill.emptyReason, 'noLogs');
  assert.match(await page.locator('.venue-feed-notice').innerText(), /近三小时未观测到/);
  assert.match(await page.locator('.venue-scoreboard h2').innerText(), /^夜间汇兑所 · 第 \d+ 时段$/);
  const scoreBox = await page.locator('.venue-scoreboard').boundingBox();
  assert.ok(scoreBox.x < 40 && scoreBox.y < 120);
  const idle = await measure('默认机位', 0);

  await stage('TradeRecorded', 1);
  await stage('TakerFunded', 2);
  await page.waitForTimeout(520);
  await fxShot(page, '02-taker-counter');
  await captureTransaction(page, 'fx');
  rpc.transaction(await now(), 'MakerFunded', 7590);
  await page.waitForFunction(() => window.__debug.venue('fx').animation.flipping);
  await waitCard(7590, 3);
  await page.waitForTimeout(260);
  await fxShot(page, '03-settlement-flaps');
  await waitCard(7590, 4);
  let debug = await fxDebug(page);
  assert.equal(debug.lastPrice, 1.080320);
  assert.equal(debug.score.count, 1);
  await show(7590);
  const section = title => detail.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  assert.deepEqual(await section('步骤').locator('dt').allTextContents(), ['录单', '买方交付', '卖方交付', '结算']);
  const links = section('步骤').locator('a');
  assert.equal(await links.count(), 4);
  for (const link of await links.all()) {
    assert.match(await link.innerText(), /^0x[0-9a-f]{6}…[0-9a-f]{4}$/);
    assert.match(await link.getAttribute('href'), /0x[0-9a-f]{64}$/);
  }
  assert.match(await section('双方实际支付').innerText(), /买方付出.*EURC[\s\S]*0x[0-9a-f]{4}…[0-9a-f]{4}\s*→\s*0x[0-9a-f]{4}…[0-9a-f]{4}[\s\S]*卖方付出.*USDC[\s\S]*1 EURC ≈ 1\.08032 USDC/s);
  assert.match(await section('结果').innerText(), /手续费.*0\.000000 (EURC|USDC) \/ 0\.000000 (EURC|USDC)[\s\S]*状态.*完成[\s\S]*结算用时/s);
  assert.doesNotMatch(await detail.innerText(), /映射原因/);
  await detail.getByRole('button', { name: '复制十六进制值', exact: true }).first().click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), rpc.template('TradeRecorded', 7590).topics[2]);
  await fxShot(page, '06-trade-details');
  await fixShot(page, '16-fx-detail');
  await escape(page);
  await page.getByRole('button', { name: '汇率走势', exact: true }).click();
  await visible(page, '.fx-trend');
  await fxShot(page, '07-rate-history');
  await page.getByRole('button', { name: '席位视图', exact: true }).click();
  await page.locator('.fx-seats summary').first().click();
  await fxShot(page, '08-maker-seats');
  await escape(page);

  rpc.transaction(await now(), 'TakerFunded', 7592);
  await waitCard(7592, 2);
  await show(7592);
  assert.equal(await section('步骤').locator('dd').first().innerText(), '本页未观测到');
  await escape(page);
  rpc.delegate(await now(), 7592);
  await waitCard(7592, 3);
  await show(7592);
  assert.match(await section('步骤').locator('dd').nth(2).innerText(), /^#\d+.*0x/s);
  await escape(page);
  rpc.transaction(await now(), 'MakerFunded', 7592, 'MakerFunded');
  await waitCard(7592, 4);
  await show(7592);
  assert.equal(await section('步骤').locator('dd').first().innerText(), '本页未观测到');
  assert.equal(await section('结果').locator('dd').nth(1).innerText(), '完成');
  await escape(page);

  const ids = [7601, 7602, 7603];
  rpc.batch(await now(), ids);
  for (const id of ids) await waitCard(id, 2);
  assert.equal((await fxDebug(page)).tradeCount, 5);

  debug = await fxDebug(page);
  assert.equal(debug.replay, null);
  await page.evaluate(at => window.__cityE2E.fxTime(at), debug.latest.at + 180_001);
  await page.waitForFunction(() => window.__debug.venue('fx').animation.replayLabel === '回放');
  const replay = await fxDebug(page);
  assert.equal(replay.replay.tradeId, '7592');
  assert.deepEqual(replay.score, debug.score);
  await fxShot(page, '04-idle-replay');

  const lanterns = count => page.waitForFunction(count => window.__debug.venue('fx').animation.lanterns === count, count);
  rpc.lanterns(await now(), [800, 10_000]);
  await lanterns(2);
  const two = (await fxDebug(page)).animation.lanternDetails;
  assert.deepEqual(two.map(row => [row.large, row.label]), [[false, '800 EURC'], [true, '1 万 EURC']]);
  assert.ok(Math.abs((two[1].scale / two[0].scale) ** 3 - 2) < .01);
  rpc.lanterns(await now(), Array.from({ length: 17 }, (_, i) => 100 + i));
  await lanterns(15);
  assert.equal((await fxDebug(page)).animation.lanternDetails.at(-1).label, '+5');
  const loaded = await measure('15 盏灯笼', 15);
  await page.waitForTimeout(1600);
  await fxShot(page, '05-eurc-lanterns');
  await fixShot(page, '17-fx-lanterns');

  // 让定时轮询完成后再监视报告生成，避免把同期的城市心跳算作报告请求。
  await page.waitForResponse(response => {
    const request = response.request();
    return rpcOrigins.has(new URL(request.url()).origin) && request.postDataJSON()?.method === 'eth_blockNumber';
  });
  await page.waitForFunction(() => window.__debug.feed()?.inFlight === false);
  const requests = [];
  const record = request => { if (!isReportChunk(request.url())) requests.push(request.url()); };
  page.on('request', record);
  try {
    await page.evaluate(at => window.__cityE2E.fxTime(at), fxBoundary);
    const button = page.locator('[data-venue=fx] .venue-shift-report');
    await button.waitFor();
    await button.evaluate(button => button.click());
    const report = page.locator('#report[data-venue-report] img');
    await report.waitFor();
    assert.deepEqual(await report.evaluate(async image => {
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }), [1200, 675]);
    assert.equal((await fxDebug(page)).history.at(-1).data.count, 2);
    assert.equal((await fxDebug(page)).score.count, 0);
    assert.deepEqual(requests, []);
  } finally { page.off('request', record); }
  await fxShot(page, '09-closing-bulletin');
  await fixShot(page, '18-fx-report');
  await escape(page);

  const sound = page.locator('#soundBtn');
  assert.equal(await sound.getAttribute('aria-pressed'), 'false');
  await sound.click();
  await page.waitForFunction(() => window.__debug.audio().running);
  assert.equal(await sound.getAttribute('aria-pressed'), 'true');
  await sound.click();
  await page.waitForFunction(() => {
    const { enabled, ctx } = window.__debug.audio();
    return !enabled && ctx === 'suspended';
  });

  async function release(warm = false) {
    await exit();
    if (warm) {
      // 地图空闲时会预热体育场，采样前等待该批常驻 GPU 资源上传完成。
      await page.waitForFunction(() => performance.getEntriesByName('stadium-warm').length > 0);
    }
    await page.evaluate(() => window.__cityE2E.expireFx());
    await page.waitForFunction(() => window.__debug.place().scenes.fx === 'disposed');
    return sampleMemory(page);
  }
  // 保持与采样相同的往返路线，让地图近景先完成首次上传。
  await release(true);
  await enter();
  const memory = [await release()];
  for (let i = 0; i < 5; i++) {
    await enter();
    memory.push(await release());
  }
  stableMemory(memory, '汇兑所五次进出并释放资源');
  assert.equal((await counters(page)).webgl2, 1);
  assert.equal(rpcCalls.eth_getTransactionReceipt ?? 0, receipts);
  writeFileSync(fxShots + 'render-stats.json', JSON.stringify({
    viewport: [desktop.width, desktop.height], idle, loaded, backfill,
    memory: memory.map(({ geometries, textures }) => ({ geometries, textures })),
    gzip: { fx: fxGzip, withDependencies: fxWithDependenciesGzip, initial: initialGzip, baseline: 206_155,
      delta: initialGzip - 206_155 },
  }, null, 2) + '\n');
}

async function verifyFxBackfill(page, rpc) {
  mkdirSync(fxShots, { recursive: true });
  await fxClock(page, rpc.historicalTime);
  await open(page, '?place=map&focus=fx&lang=zh');
  await settled(page, 'map');
  await fxHead(page, rpc);
  await mintEntry(page);
  await settled(page, 'fx');
  await page.waitForFunction(() => window.__debug.venue('fx')?.backfill.status === 'ready');
  const { backfill, lastPrice, animation } = await fxDebug(page);
  assert.equal(backfill.incomplete, false);
  assert.ok(backfill.requests > 0 && backfill.requests <= 12 && backfill.bytes > 0 && backfill.bytes <= 80_000);
  assert.equal(await fxRows(page).count(), 4);
  assert.equal(lastPrice, 1.080310);
  assert.equal(animation.lanterns, 0);
  assert.equal(animation.card, undefined);
  assert.equal(animation.flipping, false);
  log('汇兑所四笔成交回填', backfill);
  writeFileSync(fxShots + 'backfill-stats.json', JSON.stringify(backfill, null, 2) + '\n');
  await fxShot(page, '01-overview');
  await fixShot(page, '32-fx-trade-board');
}

async function verifyFxLate(page, rpc) {
  await fxClock(page);
  await open(page, '?place=map&focus=fx&lang=zh');
  await settled(page, 'map');
  await fxHead(page, rpc);
  rpc.transaction(await page.evaluate(() => Date.now()), 'MakerFunded', 7589);
  await fxHead(page, rpc);
  await mintEntry(page);
  await settled(page, 'fx');
  await fxRows(page).filter({ hasText: '成交 #7589' }).waitFor();
  const { replayed, animation, latest } = await fxDebug(page);
  assert.equal(replayed, 1);
  assert.equal(latest.tradeId, '7589');
  assert.equal(animation.flipping, false);
  assert.equal(animation.counter, undefined);
  assert.equal(animation.card, undefined);
  assert.equal(animation.lanterns, 0);
}

async function verifyFxCloseup(page, rpc) {
  mkdirSync(fxShots, { recursive: true });
  await fxClock(page);
  await open(page, '?place=fx&lang=zh&capture=fx-lantern');
  await settled(page, 'fx');
  await fxHead(page, rpc);
  rpc.lanterns(await page.evaluate(() => Date.now()), [12_500]);
  await page.waitForFunction(() => window.__debug.venue('fx').animation.lanternDetails[0]?.label === '1.25 万 EURC');
  await page.waitForTimeout(3300);
  await fxShot(page, '11-large-lantern-closeup');
}

function vaultMock() {
  const fixture = JSON.parse(readFileSync(root + 'tests/fixtures/city/bridge.json', 'utf8'));
  const template = name => fixture.logs.find(log => BRIDGE.events[log.topics[0]]?.name === name);
  const logs = [], requests = [];
  const hex = value => '0x' + value.toString(16);
  const word = value => '0x' + value.toString(16).padStart(64, '0');
  let head = fixture.head + 40;
  const mockVault = {
    requests,
    get head() { return head; },
    advance: () => ++head,
    rolling: false,
    add(name, at, { paired = false, nonUsdc = false } = {}) {
      const source = template(name);
      const block = ++head;
      const newTransaction = nonUsdc || (name === 'AttestationUsed' && !paired);
      const log = { ...source, topics: [...source.topics], blockNumber: hex(block),
        blockTimestamp: hex(Math.floor(at / 1000)), transactionHash: newTransaction ? word(block) : source.transactionHash };
      if (name === 'Deposited') log.data = word(50_000_000_000n);
      if (nonUsdc) log.topics[1] = word(0x123n);
      logs.push(log);
      if (paired) {
        const mint = fixture.logs.find(item => item.transactionHash === source.transactionHash &&
          item.address === USDC && REGISTRY.mainnet.events[item.topics[0]] === 'Mint');
        assert.ok(mint, '铸入夹具应含同交易的 USDC 铸造日志');
        logs.push({ ...mint, blockNumber: log.blockNumber, blockTimestamp: log.blockTimestamp });
      }
      return log;
    },
    respond(method, params) {
      const filter = params?.[0];
      requests.push(method === 'eth_getLogs' ? { method, address: filter.address, topics: filter.topics } : { method });
      if (method === 'eth_blockNumber') return hex(mockVault.rolling ? ++head : head);
      if (method !== 'eth_getLogs') return;
      return logs.filter(log => [filter.address].flat().includes(log.address) &&
        Number(log.blockNumber) >= Number(filter.fromBlock) && Number(log.blockNumber) <= Number(filter.toBlock) &&
        (filter.topics ?? []).every((choice, i) => choice == null || [choice].flat().includes(log.topics[i])));
    },
  };
  return mockVault;
}

async function openVaultMap(page) {
  await page.addInitScript(() => localStorage.setItem('arc-mint-camera-follow', '0'));
  await fxClock(page, vaultBoundary - 33 * 60_000);
  await open(page, '?place=map&focus=vault&lang=zh');
  await settled(page, 'map');
  await page.waitForFunction(() => window.__debug.feed()?.lastBlock > 0 && window.__cityE2E.feeHistory > 0);
}

function sampleVaultFrames(page, phase = null) {
  return page.evaluate(phase => new Promise((resolve, reject) => {
    const samples = [];
    let previous, calls = 0, triangles = 0;
    function frame(now) {
      const { render, animation } = window.__debug.venue('vault');
      if (animation.phase !== phase) return reject(new Error('金库在连续采样 120 帧前已切换动画状态'));
      if (previous != null) samples.push(now - previous);
      previous = now;
      calls = Math.max(calls, render.calls);
      triangles = Math.max(triangles, render.triangles);
      if (samples.length < 120) return requestAnimationFrame(frame);
      samples.sort((a, b) => a - b);
      resolve({ ...render, calls, triangles, medianMs: (samples[59] + samples[60]) / 2 });
    }
    requestAnimationFrame(frame);
  }), phase);
}

async function vaultPollingRounds(page, rpc) {
  const start = rpc.requests.length, head = rpc.head;
  rpc.rolling = true;
  try {
    await page.waitForFunction(target => window.__debug.feed()?.lastBlock >= target, head + 4);
  } finally { rpc.rolling = false; }
  return rpc.requests.slice(start);
}

async function verifyVault(page, rpc) {
  mkdirSync(vaultShots, { recursive: true });
  const shot = name => page.screenshot({ path: vaultShots + name + '.png', animations: 'disabled' });
  const shell = page.locator('[data-venue=vault]');
  const detail = shell.locator('.venue-detail');
  const row = name => vaultRows(page).filter({ hasText: name });
  const add = async (name, options) => rpc.add(name, await page.evaluate(() => Date.now()), options);
  const waitStage = (name, progress) => page.waitForFunction(([name, progress]) => {
    const { animation } = window.__debug.venue('vault');
    return animation.phase === name && animation.progress >= progress;
  }, [name, progress]);
  async function stageShot(name, phase, progress, moving = false) {
    await waitStage(phase, progress);
    if (moving) {
      const first = (await vaultDebug(page)).animation.progress;
      await waitStage(phase, first + .012);
    }
    const { render, animation } = await vaultDebug(page);
    assert.equal(animation.phase, phase);
    assert.equal(animation.vehicle, phase.endsWith('-van') || phase === 'credit-capsule');
    budget(render, 'high', 250, 250_000, '金库 ' + phase);
    if (phase === 'deposit-capsule') await captureTransaction(page, 'vault');
    await shot(name);
    return render;
  }

  await openVaultMap(page);
  await shot('10-map-sign');
  const mapRequests = await vaultPollingRounds(page, rpc);
  await vaultEnter(page);
  await vaultReady(page);
  const initial = await vaultDebug(page);
  assert.ok(Number.isFinite(initial.period.start));
  assert.equal(initial.score.net, 0);
  assert.equal(initial.backfill.emptyReason, 'noLogs');
  assert.ok(initial.backfill.requests <= 6 && initial.backfill.bytes <= 80_000);
  assert.match(await shell.locator('.venue-feed-notice').innerText(), /最近 30 分钟/);
  await clickFacility(page, 'vault', 'door');
  await detail.getByRole('heading', { name: '金库大门 · 本期', exact: true }).waitFor();
  await detail.getByText('本时段没有记录', { exact: true }).waitFor();
  await page.locator('.venue-detail-close').click();
  await clickFacility(page, 'vault', 'deposit');
  await detail.getByText('本期还没有存入记录', { exact: true }).waitFor();
  await page.locator('.venue-detail-close').click();
  const vaultRequests = await vaultPollingRounds(page, rpc);
  assert.equal(mapRequests.filter(({ method }) => method === 'eth_blockNumber').length, 4);
  assert.equal(vaultRequests.filter(({ method }) => method === 'eth_blockNumber').length, 4);
  const signatures = requests => requests.map(request => JSON.stringify(request)).sort();
  assert.deepEqual(signatures(vaultRequests), signatures(mapRequests), '同样四轮主轮询的请求数量与过滤器应一致');
  log('金库前后各四轮常驻请求', { map: mapRequests.length, vault: vaultRequests.length });
  await shot('01-hall');
  const idle = await sampleVaultFrames(page);
  budget(idle, 'high', 250, 250_000, '金库默认机位');
  assert.ok(idle.medianMs <= 12, '金库默认机位帧时间中位数超出 12 ms');

  const live = [];
  await add('Deposited');
  live.push(await stageShot('02-deposit', 'deposit-capsule', .48));
  await add('GatewayBurned');
  live.push(await stageShot('03a-withdraw-tube', 'withdraw-tube', .23));
  live.push(await stageShot('03b-withdraw-van', 'withdraw-van', .67, true));
  const batch = await add('BatchProcessed');
  // 运钞车刚开始行驶时采样，给 120 帧留出足够时间，再截图。
  await waitStage('batch-van', .02);
  const moving = await sampleVaultFrames(page, 'batch-van');
  budget(moving, 'high', 250, 250_000, '金库运钞车行驶中');
  assert.ok(moving.medianMs <= 12, '金库运钞车行驶中帧时间中位数超出 12 ms');
  live.push(moving, await stageShot('04-batch', 'batch-van', .40, true));
  await add('AttestationUsed', { paired: true });
  live.push(await stageShot('05a-credit-van', 'credit-van', .42, true));
  live.push(await stageShot('05b-credit-capsule', 'credit-capsule', .70));
  assert.equal(await vaultRows(page).count(), 4);
  assert.deepEqual(await vaultRows(page).locator('strong').evaluateAll(items => items.map(item => item.className)),
    ['vault-credit', 'vault-batch', 'vault-withdraw', 'vault-deposit']);
  assert.deepEqual((await vaultDebug(page)).score, {
    deposited: 50_000, withdrawn: 7.007678, net: 49_992.992322, hottest: 3, batches: 1, nonUsdc: 0,
  });

  await row('批处理').click();
  await add('AttestationUsed');
  live.push(await stageShot('06-detail', 'credit-van', .42, true));
  await fixShot(page, '19-vault-detail');
  const hash = vaultField(detail, '批次哈希');
  assert.equal(await hash.locator('code').innerText(), shortHex(batch.topics[1]));
  assert.match(await hash.innerText(), /#6047AB/);
  assert.equal(await hash.locator('button').count(), 1);
  assert.ok(!(await detail.innerText()).includes(batch.topics[1]));
  assert.equal(await hash.locator('.hex-chip').evaluate(line => {
    const [value, button] = [...line.children].map(item => item.getBoundingClientRect());
    const drawer = line.closest('.venue-drawer').getBoundingClientRect();
    return button.right < drawer.right && value.right < button.left &&
      value.top < button.bottom && button.top < value.bottom;
  }), true, '哈希与复制按钮应同排且容纳在字段中');
  await hash.getByRole('button', { name: '复制十六进制值', exact: true }).click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), batch.topics[1]);
  await escape(page);
  await add('Deposited', { nonUsdc: true });
  await vaultCityCount(page, 6);
  const { deposited, withdrawn, net, nonUsdc } = (await vaultDebug(page)).score;
  assert.deepEqual({ deposited, withdrawn, net, nonUsdc },
    { deposited: 50_000, withdrawn: 7.007678, net: 49_992.992322, nonUsdc: 1 });

  await clickFacility(page, 'vault', 'dispatch');
  await visible(page, '.vault-flow');
  await shot('07-flows');
  await shell.getByRole('button', { name: '造币厂配对', exact: true }).click();
  const pairs = shell.locator('.vault-pairs tbody tr').filter({ hasText: '铸入' });
  assert.deepEqual(await pairs.locator('td:last-child').allTextContents(), ['未配对', '已配对']);
  assert.match(await pairs.last().locator('td:nth-child(2)').innerText(), /铸造/);
  await shot('08-pairs');
  await shell.getByRole('button', { name: '流水', exact: true }).click();

  await page.evaluate(() => {
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (this.canvas.width === 1200 && this.canvas.height === 675) window.__cityE2E.reportText.push(text);
      return fillText.call(this, text, ...args);
    };
    window.__cityE2E.reportText = [];
  });
  async function report(at) {
    const requests = [];
    const record = request => { if (!isReportChunk(request.url())) requests.push(request.url()); };
    // 在刚完成一轮轮询时跨整点，期间记录所有请求，包括本地资源。
    const head = rpc.advance();
    await page.waitForFunction(head => window.__debug.feed()?.lastBlock === head, head);
    page.on('request', record);
    try {
      await page.evaluate(time => {
        window.__cityE2E.reportText = [];
        window.__cityE2E.fxTime(time);
      }, at);
      await page.waitForFunction(time => window.__debug.venue('vault').period.start === time, at);
      await shell.locator('.venue-shift-report').evaluate(button => button.click());
      const image = page.locator('#report[data-venue-report]:not([hidden]) img[src^="blob:"]');
      assert.deepEqual(await image.evaluate(async img => {
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }), [1200, 675]);
      assert.deepEqual(requests, []);
      return page.evaluate(() => window.__cityE2E.reportText);
    } finally { page.off('request', record); }
  }

  const filledReport = await report(vaultBoundary);
  assert.ok(filledReport.includes('金库日报'));
  assert.ok(!filledReport.includes('本时段没有记录'));
  assert.equal((await vaultDebug(page)).score.net, 0);
  await shot('09-report');
  await escape(page);
  const emptyReport = await report(vaultBoundary + 3_600_000);
  assert.ok(emptyReport.includes('本时段没有记录'), '空营业日的日报应绘制空时段文案');
  await escape(page);

  const sound = page.locator('#soundBtn');
  assert.equal(await sound.getAttribute('aria-pressed'), 'false');
  await sound.click();
  await page.waitForFunction(() => window.__debug.audio().running);
  assert.equal(await sound.getAttribute('aria-pressed'), 'true');
  await sound.click();
  await page.waitForFunction(() => {
    const { enabled, ctx } = window.__debug.audio();
    return !enabled && ctx === 'suspended';
  });

  async function release() {
    await vaultExit(page);
    await page.evaluate(() => window.__cityE2E.expireFx());
    await page.waitForFunction(() => window.__debug.place().scenes.vault === 'disposed');
    return sampleMemory(page);
  }
  // 首次转场会把沿途可见的地图资源上传 GPU；场所外观远景简化后，飞行途中切换的远景版和完整外观也只在首次出现时上传。
  // 因此先完整进出一次预热，再取基线开始五次测量。
  await release();
  await vaultEnter(page);
  const memory = [await release()];
  for (let i = 0; i < 5; i++) {
    await vaultEnter(page);
    memory.push(await release());
  }
  stableMemory(memory, '金库五次进出并释放资源');

  assert.equal(rpc.requests.filter(({ method }) => method === 'eth_getTransactionReceipt').length, 0);
  writeFileSync(vaultShots + 'render-stats.json', JSON.stringify({
    viewport: desktop, idle, moving, peak: { calls: Math.max(idle.calls, ...live.map(render => render.calls)),
      triangles: Math.max(idle.triangles, ...live.map(render => render.triangles)) },
    memory: memory.map(({ geometries, textures }) => ({ geometries, textures })),
    backfill: initial.backfill, polling: { map: mapRequests.length, vault: vaultRequests.length },
    gzip: { vault: vaultGzip, withDependencies: vaultWithDependenciesGzip, initial: initialGzip,
      baseline: beforeVaultGzip, delta: initialGzip - beforeVaultGzip },
  }, null, 2) + '\n');
}

async function verifyVaultReplay(page, rpc) {
  await openVaultMap(page);
  const now = await page.evaluate(() => Date.now());
  rpc.add('Deposited', now);
  const burned = rpc.add('GatewayBurned', now);
  await vaultCityCount(page, 2);
  await vaultEnter(page);
  await vaultReady(page);
  const { replayed, animation } = await vaultDebug(page);
  assert.equal(replayed, 2);
  assert.equal(await vaultRows(page).count(), 2);
  const { phase, progress, played, queued, capsule, vehicle } = animation;
  assert.deepEqual({ phase, progress, played, queued, capsule, vehicle },
    { phase: null, progress: 0, played: 0, queued: 0, capsule: false, vehicle: false });
  const burnedRow = 'li[data-action^="' + burned.transactionHash + ':"] button';
  await page.locator('[data-venue=vault] ' + burnedRow).click();
  const vaultDetail = page.locator('[data-venue=vault] .venue-detail');
  const amount = await vaultField(vaultDetail, '转出').innerText();
  const domain = await vaultField(vaultDetail, '目的域').innerText();
  await escape(page);
  await vaultExit(page);
  await focusVenue(page, 'bridge');
  await mintEntry(page);
  await settled(page, 'bridge');
  await page.locator('[data-venue=bridge] ' + burnedRow).click();
  const bridgeDetail = page.locator('[data-venue=bridge] .venue-detail');
  assert.equal(await vaultField(bridgeDetail, '方向').innerText(), '出城');
  assert.equal(await vaultField(bridgeDetail, '去向链').innerText(), domain);
  assert.equal(await vaultField(bridgeDetail, '金额').innerText(), amount);
}

function marketMock() {
  const word = n => BigInt.asUintN(256, BigInt(n)).toString(16).padStart(64, '0');
  const hex = n => '0x' + n.toString(16);
  const [weth, btc] = ['WETH', 'cirBTC'].map(symbol => Object.keys(TOKENS).find(token => TOKENS[token].symbol === symbol));
  const escrow = Object.keys(REGISTRY.mainnet.contracts).find(addr => REGISTRY.mainnet.contracts[addr].role === 'fx');
  const v3Pool = whaleAddress(0x301), v4Pool = '0x' + word(0x401);
  const logs = [], receipts = new Map(), requests = [];
  const pairs = new Map([[v3Pool, [weth, USDC]]]);
  let head = 100_000, index = 0, throttle = false, pairGate, overload = false;
  function append(at, address, topics, values) {
    const log = { address, topics, data: '0x' + values.map(word).join(''), blockNumber: hex(head),
      blockTimestamp: hex(Math.floor(at / 1000)), logIndex: hex(index), transactionHash: '0x' + word(++index) };
    logs.push(log);
    return log;
  }
  const topic = address => '0x' + word(address);
  const swap = (at, pool, sender, amount0, amount1, v4) => {
    const ratio = pool === v3Pool ? .00000000134 : v4 || pairs.get(pool)?.[0] === btc ? 435 : 1;
    const sqrt = BigInt(Math.round(2 ** 96 * Math.sqrt(ratio)));
    return append(at, v4 ? V4_MANAGER : pool,
      v4 ? [SWAP_V4, pool, topic(sender)] : [SWAP_V3, topic(sender), topic(sender)],
      [amount0, amount1, sqrt, 1, 0, ...(v4 ? [3000] : [])]);
  };
  const approve = (at, spender, amount, expiry = null, owner = whaleAddress(0x801)) => append(at, expiry == null ? USDC : PERMIT2,
    expiry == null ? [APPROVAL, topic(owner), topic(spender)] : [PERMIT2_APPROVAL, topic(owner), topic(USDC), topic(spender)],
    expiry == null ? [amount] : [amount, expiry]);
  return {
    get head() { return head; }, v3Pool, v4Pool, requests,
    goldTransfer(at, from, to, amount) {
      return append(at, CIRBTC, [TRANSFER_TOPIC, topic(from), topic(to)], [amount]);
    },
    goldSwap(at, price) {
      const trader = topic(whaleAddress(0x1008));
      return append(at, GOLD_POOLS[0], [SWAP_V3, trader, trader],
        [-10_000_000, Math.round(price * 100_000), BigInt(Math.round(2 ** 96 * Math.sqrt(price / 100))), 1, 0]);
    },
    operation(at, sender, { success = true, paymaster = ZERO } = {}) {
      return append(at, ENTRY_POINT, [USER_OPERATION, topic(index + 0x1000), topic(sender), topic(paymaster)],
        [index, Number(success), 48_000_000_000_000n, 72_000]);
    },
    deploy(at, sender) {
      return append(at, ENTRY_POINT, [ACCOUNT_DEPLOYED, topic(index + 0x1000), topic(sender)], [0xabc, 0]);
    },
    holdPair() {
      let release;
      pairGate = new Promise(resolve => { release = resolve; });
      return () => { pairGate = undefined; release(); };
    },
    advance() { head++; return head; },
    throttle() { throttle = true; },
    overload() { overload = true; },
    swaps(at) {
      head++;
      const representative = swap(at, v3Pool, whaleAddress(0x811), -52332442881802664n, 70000000, false);
      for (let i = 0; i < 2; i++) {
        const sender = whaleAddress(0x821 + i);
        const log = swap(at, v4Pool, sender, -210000n, 90000000n, true);
        receipts.set(log.transactionHash, { transactionHash: log.transactionHash, logs: [log, ...[btc, USDC].map(address => ({
          address, topics: [TRANSFER_TOPIC, topic(V4_MANAGER), topic(sender)], data: '0x' + word(1),
        }))] });
      }
      // 四排招牌中，前两排可识别；其它摊位用池编号保留。
      const coin = whaleAddress(0x1222ab);
      const stallAddress = i => whaleAddress((0x32a1ddn + BigInt(i) * 0x091addn) << 136n);
      const other0 = stallAddress(0), other1 = stallAddress(1);
      pairs.set(other0, [coin, USDC]);
      pairs.set(other1, [btc, USDC]);
      for (let i = 0; i < 14; i++) {
        const pool = stallAddress(i);
        for (let j = 0; j < 2; j++) swap(at, pool, whaleAddress(0xa00 + i * 10 + j), -1300n, 27000000n, false);
      }
      // 将两个关注摊位排到最近处，并让顾客分布到街道两边。
      for (let j = 0; j < 5; j++) {
        swap(at, v3Pool, whaleAddress(0xb01 + j), -65332442881802664n, 87500000n, false);
        const sender = whaleAddress(0xb11 + j);
        swap(at, v4Pool, sender, -1300n, 17000000n, true);
      }
      return representative.transactionHash;
    },
    approvals(at) {
      head++;
      approve(at, escrow, 34_000_000n);
      approve(at, escrow, (1n << 256n) - 1n);
      approve(at, whaleAddress(0x51), 0n);
      const permit = approve(at, whaleAddress(0x52), 250_000n, Math.floor(at / 1000) + 120);
      return permit;
    },
    stockKeys(at) {
      head++;
      for (let i = 0; i < 45; i++) {
        const spender = whaleAddress(0x5100 + i % 6);
        const limit = i % 8 === 0 ? (1n << 256n) - 1n : 10n ** BigInt(1 + i % 12);
        approve(at, spender, limit, null, whaleAddress(0x9300 + i));
      }
    },
    poolApproval(at) {
      head++;
      approve(at, v3Pool, 125_000_000n);
      approve(at, v3Pool, 500_000_000n);
    },
    respond(method, params) {
      if (method === 'eth_blockNumber') return hex(head);
      const [arg] = params ?? [];
      const topic0 = [arg?.topics?.[0]].flat();
      const market = method === 'eth_getLogs' && (
        topic0.length === 2 && (topic0.includes(SWAP_V4) && topic0.includes(SWAP_V3) || topic0.includes(APPROVAL) && topic0.includes(PERMIT2_APPROVAL)) ||
        [arg?.address].flat().includes(CIRBTC) || arg?.address === ENTRY_POINT || arg?.address === postMapSample.filters[0].address ||
        topic0.includes(dockMapSample.filters[0].topics[0][0]) ||
        [arg?.address].flat().includes(AGENT_REGISTRIES.identity)
      );
      if (market || method === 'eth_call' || method === 'eth_getTransactionReceipt') {
        requests.push({ method, arg, market, at: performance.now() });
      }
      if (method === 'eth_getTransactionReceipt') return receipts.get(arg);
      if (method === 'eth_call') {
        if (arg.to === MULTICALL3) return;
        const pair = pairs.get(arg.to);
        if (pairGate && arg.to === v3Pool) return pairGate.then(() => topic(pair[arg.data === '0x0dfe1681' ? 0 : 1]));
        return pair ? topic(pair[arg.data === '0x0dfe1681' ? 0 : 1]) : '0x';
      }
      if (method !== 'eth_getLogs') return;
      if (overload && market) {
        overload = false;
        return [{ data: '0x' + '0'.repeat(36_000) }];
      }
      if (throttle && !market) {
        throttle = false;
        return { error: { code: -32005, message: '模拟限流' } };
      }
      return logs.filter(log => Number(log.blockNumber) >= Number(arg.fromBlock) && Number(log.blockNumber) <= Number(arg.toBlock)
        && (!arg.address || [arg.address].flat().includes(log.address))
        && (arg.topics ?? []).every((entry, i) => entry == null || [entry].flat().includes(log.topics[i])));
    },
  };
}

async function enterMarket(page, id) {
  await focusVenue(page, id);
  await mintEntry(page);
  await settled(page, id);
}


async function sampleMarketFrames(page) {
  return page.evaluate(() => new Promise(resolve => {
    const samples = [];
    let previous, calls = 0, triangles = 0;
    function frame(now) {
      if (previous != null) samples.push(now - previous);
      previous = now;
      const { render } = window.__debug.place();
      calls = Math.max(calls, render.calls);
      triangles = Math.max(triangles, render.triangles);
      if (samples.length < 120) return requestAnimationFrame(frame);
      samples.sort((a, b) => a - b);
      resolve({ ...render, calls, triangles, medianMs: (samples[59] + samples[60]) / 2, p95Ms: samples[113] });
    }
    requestAnimationFrame(frame);
  }));
}

async function openMarketReport(page, id, title, rpc) {
  const head = rpc.advance();
  await page.waitForFunction(([id, head]) => window.__debug.feed()?.lastBlock === head &&
    window.__debug.venue(id).liveQuery.cursor === head, [id, head]);
  // 固定链头再等两次主轮询，确保隔轮运行的跨链查询也已追上。
  for (let poll = 0; poll < 2; poll++) {
    await page.waitForResponse(response => {
      const request = response.request();
      return rpcOrigins.has(new URL(request.url()).origin) && request.method() === 'POST' &&
        request.postDataJSON()?.method === 'eth_blockNumber';
    });
  }
  const { period } = await marketDebug(page, id);
  const network = [];
  const listen = request => {
    const url = new URL(request.url());
    // 首次打开报告会按需加载绘图代码，报告数据仍由场所状态提供。
    if (url.origin === base && request.method() === 'GET' && /^\/assets\/report-card-[\w-]+\.js$/.test(url.pathname)) return;
    if (!['blob:', 'data:'].includes(url.protocol)) network.push(request.url());
  };
  page.on('request', listen);
  try {
    const button = page.getByRole('button', { name: title, exact: true });
    if (!(await button.count())) await page.evaluate(end => window.__cityE2E.fxTime(end + 100), period.end);
    await button.waitFor();
    await button.evaluate(element => element.click());
    const image = page.locator('#report[data-venue-report]:not([hidden]) img[src^="blob:"]');
    await image.waitFor();
    assert.deepEqual(await image.evaluate(async img => { await img.decode(); return [img.naturalWidth, img.naturalHeight]; }),
      [1200, 675]);
    assert.deepEqual(network, [], '生成报告期间没有网络请求');
  } finally {
    page.off('request', listen);
  }
}

async function traceMarket(page, rpc, scenario) {
  page.setDefaultTimeout(40_000);
  try {
    await scenario(page, rpc);
  } catch (error) {
    const state = await page.evaluate(() => ({
      place: window.__debug?.place?.(), head: window.__debug?.state?.().lastBlock,
      market: ['bazaar', 'keys', 'gold', 'apartments'].map(id => {
        const venue = window.__debug?.venue?.(id);
        return venue && { id, query: venue.liveQuery, stalls: venue.stalls, sparks: venue.sparks, wall: venue.wall };
      }),
    }));
    log('场所验收失败时的查询状态', { ...state, requests: rpc.requests.slice(-12) });
    throw error;
  }
}

async function verifyMarket(page, rpc) {
  mkdirSync(marketShots, { recursive: true });
  await fxClock(page, Date.parse('2026-12-06T20:21:00Z'));
  await page.addInitScript(() => localStorage.setItem('arc-mint-camera-follow', '0'));
  const now = () => page.evaluate(() => Date.now());
  const setTime = time => page.evaluate(time => window.__cityE2E.fxTime(time), time);
  const waitDebug = (id, field, value) => page.waitForFunction(([id, field, value]) =>
    window.__debug.venue(id)?.[field] === value, [id, field, value]);
  const waitRound = (id, n) => page.waitForFunction(([id, n]) => window.__debug.venue(id)?.liveQuery?.rounds >= n, [id, n]);
  const exit = async id => {
    await page.locator('[data-venue=' + id + '] > button').click();
    await settled(page, 'map');
    const { running, rounds } = (await marketDebug(page, id)).liveQuery;
    assert.equal(running, false);
    return rounds;
  };
  const mapHint = (id, at) => page.waitForFunction(([id, at]) => window.__debug.marketMap()?.[id + 'Hint']?.at === at, [id, at]);
  const tradeEffects = ({ season, sparks }) => season ? season.steam + season.embers : sparks;

  await open(page, '?place=map&focus=bazaar&lang=zh');
  await settled(page, 'map');
  await page.waitForFunction(() => window.__debug.feed()?.lastBlock > 0);
  await marketShot(page, '14-map-bazaar-sign');
  await focusVenue(page, 'keys');
  await page.locator('.city-panel h2').filter({ hasText: '钥匙铺' }).waitFor();
  await marketShot(page, '15-map-keys-sign');

  await enterMarket(page, 'bazaar');
  await waitRound('bazaar', 1);
  log('夜市已进场并启动轮询');
  assert.equal((await marketDebug(page, 'bazaar')).liveQuery.running, true);
  const releasePair = rpc.holdPair();
  const representative = rpc.swaps(await now());
  const tradeButton = page.locator('[data-venue=bazaar] li[data-action^="' + representative + ':"] button');
  const bazaarDetail = page.locator('[data-venue=bazaar] .venue-detail');
  try {
    await tradeButton.getByText('池 #' + rpc.v3Pool.slice(-4), { exact: true }).waitFor();
    const pending = await marketDebug(page, 'bazaar');
    assert.ok(pending.liveQuery.cursor >= rpc.head);
    assert.equal(pending.liveQuery.requests, pending.liveQuery.rounds);
    await page.waitForFunction(() => window.__debug.venue('bazaar').popups >= 4);
    await marketShot(page, '03-bazaar-popup');
    await page.waitForFunction(() => {
      const { season, sparks } = window.__debug.venue('bazaar');
      return season ? season.steam > 0 && season.embers > 0 && season.steam + season.embers >= 41 : sparks >= 41;
    });
    await marketShot(page, '02-bazaar-sparks');
    await captureTransaction(page, 'bazaar');
    await tradeButton.click();
    assert.match(await bazaarDetail.innerText(), /池 #[0-9a-f]{4}/);
  } finally {
    releasePair();
  }
  await bazaarDetail.getByText('WETH / USDC', { exact: true }).waitFor();
  assert.match(await bazaarDetail.innerText(), /0\.0523324\d* WETH/);
  assert.equal(tradeEffects(await marketDebug(page, 'bazaar')), 41, '补足币对时没有重复播放成交特效');
  await escape(page);
  const unknownAsset = marketRows(page, 'bazaar').getByText(/^池 #[0-9a-f]{4}$/);
  await unknownAsset.first().waitFor();
  await marketRows(page, 'bazaar').filter({ hasText: '卖出 cirBTC' }).first().waitFor();
  await waitDebug('bazaar', 'popups', 0);
  await marketShot(page, '01-bazaar-overview');
  const timeCell = marketRows(page, 'bazaar').first().locator('time');
  assert.match(await timeCell.innerText(), /^\d{2}:\d{2}:\d{2}$/);
  assert.ok(await timeCell.evaluate(node => node.scrollWidth <= node.clientWidth));
  await fixShot(page, '20-bazaar');
  const bazaar = await marketDebug(page, 'bazaar');
  assert.equal(bazaar.stalls, 16);
  assert.ok(bazaar.crowd > 20);
  assert.ok(bazaar.recent.some(trade => trade.pool === rpc.v3Pool && trade.label === 'WETH / USDC' &&
    trade.direction === 'buy' && trade.color === 'warm'));
  assert.equal(bazaar.recent.filter(trade => trade.pool === rpc.v4Pool && trade.label === 'cirBTC / USDC' &&
    trade.direction === 'sell' && trade.color === 'cool').length, 7);
  assert.equal(rpc.requests.filter(request => request.method === 'eth_getTransactionReceipt').length, 1);
  const buy = marketRows(page, 'bazaar').filter({ hasText: '买入 WETH' });
  assert.match(await buy.first().innerText(), /USDC/);
  assert.match(await marketRows(page, 'bazaar').filter({ hasText: '卖出 cirBTC' }).first().innerText(), /USDC/);
  assert.match(await page.locator('[data-venue=bazaar] .venue-ticker').innerText(), /买入 WETH|卖出 cirBTC/);
  const bazaarRender = await sampleMarketFrames(page);
  budget(bazaarRender, 'high', 280, 300_000, '夜市 120 帧');
  assert.ok(bazaarRender.medianMs <= 12, '夜市帧时间中位数超出 12 ms');
  await tradeButton.click();
  assert.match(await bazaarDetail.innerText(), /买入 WETH/);
  assert.match(await bazaarDetail.innerText(), /0\.0523324\d* WETH/);
  await marketShot(page, '04-bazaar-detail');
  const languageShots = process.env.CITY_LANG_SHOTS;
  const painted = await page.evaluate(() => {
    const context = CanvasRenderingContext2D.prototype;
    const fillText = context.fillText;
    const words = [];
    context.fillText = function (value, ...args) {
      words.push(value);
      return fillText.call(this, value, ...args);
    };
    try { document.querySelector('#langBtn').click(); }
    finally { context.fillText = fillText; }
    return words;
  });
  for (const word of ['LATE', 'BITES', 'SWEET', 'SOUP', 'BBQ']) assert.ok(painted.includes(word), word);
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await bazaarDetail.getByRole('heading', { name: 'Mapping reason', exact: true }).waitFor();
  assert.match(await bazaarDetail.innerText(), /amount[01] is (positive|negative)/);
  assert.doesNotMatch(await bazaarDetail.innerText(), /[一-鿿]/);
  const ticker = page.locator('[data-venue=bazaar] .venue-ticker');
  assert.match(await ticker.innerText(), /Buy WETH|Sell cirBTC/);
  assert.doesNotMatch(await ticker.innerText(), /[一-鿿]/);
  await escape(page);
  if (languageShots) {
    mkdirSync(languageShots, { recursive: true });
    await page.screenshot({ path: languageShots + '/bazaar-en.png', scale: 'css', animations: 'disabled' });
  }
  await page.locator('#langBtn').click();
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN');
  await page.getByRole('button', { name: '摊位', exact: true }).click();
  await page.getByRole('button', { name: 'WETH / USDC', exact: true }).click();
  await visible(page, '.market-chart');
  await marketShot(page, '05-bazaar-stall');
  const bazaarStopped = await exit('bazaar');

  await enterMarket(page, 'keys');
  await waitRound('keys', 1);
  const permit = rpc.approvals(await now());
  const waitAnimation = (type, played) => page.waitForFunction(([type, played]) => {
    const keys = window.__debug.venue('keys');
    return keys.animation === type && keys.played === played;
  }, [type, played]);
  await waitAnimation('grind', 1);
  await captureTransaction(page, 'keys');
  await marketShot(page, '08-keys-grinding');
  await waitAnimation('master', 2);
  await marketShot(page, '09-keys-master');
  await waitAnimation('recycle', 3);
  await marketShot(page, '10-keys-recycle');
  await waitAnimation('grind', 4);
  await marketShot(page, '11-keys-permit2');
  // 磨好的钥匙要飞上墙后才挂出沙漏，等这一笔播完再核对墙面。
  await page.waitForFunction(() => window.__debug.venue('keys').hourglasses === 1);
  const keys = await marketDebug(page, 'keys');
  assert.equal(keys.liveQuery.requests, keys.liveQuery.rounds);
  assert.deepEqual(keys.recent.map(({ type, teeth, permit2, hourglassEmpty }) => [type, teeth, permit2, hourglassEmpty]),
    [['grind', 8, false, false], ['master', 12, false, false], ['recycle', 1, false, false], ['grind', 6, true, false]]);
  assert.equal(keys.wall, 3);
  assert.equal(keys.master, 1);
  assert.equal(keys.hourglasses, 1);
  assert.ok(keys.sand > 0 && keys.sand < 1);
  assert.deepEqual(keys.recent.flatMap(row => row.hint ?? []), [{ place: 'fx' }]);
  const fxAt = await page.evaluate(() => window.__debug.marketMap().fxHint.at);
  assert.match(await marketRows(page, 'keys').filter({ hasText: 'FxEscrow' }).first().innerText(), /USDC\s+无限额\s+FxEscrow/);
  assert.match(await marketRows(page, 'keys').filter({ hasText: '回收' }).innerText(), /\d\d:\d\d:\d\d\s+USDC\s+回收\s+0x/);
  assert.match(await marketRows(page, 'keys').filter({ has: page.getByText('34', { exact: true }) }).innerText(), /\d\d:\d\d:\d\d\s+USDC\s+34\s+FxEscrow/);
  await page.locator('[data-venue=keys] li[data-action^="' + permit.transactionHash + ':"] button').click();
  const keysDetail = page.locator('[data-venue=keys] .venue-detail');
  assert.match(await keysDetail.innerText(), /Permit2 到期/);
  assert.match(await keysDetail.innerText(), /0\.250000 USDC/);
  await marketShot(page, '12-keys-detail');
  await fixShot(page, '21-keys-detail');
  await escape(page);
  await setTime(fxAt + 1000);
  await exit('keys');
  await focusVenue(page, 'fx');
  await page.locator('.city-panel h2').filter({ hasText: '汇兑所' }).waitFor();
  await mapHint('fx', fxAt);
  await marketShot(page, '16-map-fx-hint');
  assert.equal((await marketDebug(page, 'bazaar')).liveQuery.rounds, bazaarStopped);

  // 上一提示已过十秒，新池子授权单独触发一次。
  await setTime(fxAt + 11_000);
  rpc.stockKeys(await now());
  rpc.poolApproval(await now());
  await page.waitForFunction(head => window.__debug.feed()?.lastBlock >= head, rpc.head);
  await enterMarket(page, 'keys');
  await page.waitForFunction(() => window.__debug.venue('keys').wall === 50);
  const poolKeys = await marketDebug(page, 'keys');
  assert.deepEqual(poolKeys.recent.slice(-2).flatMap(row => row.hint ?? []), [{ place: 'bazaar', pool: rpc.v3Pool }]);
  const poolAt = await page.evaluate(() => window.__debug.marketMap().bazaarHint.at);
  const keysRender = await sampleMarketFrames(page);
  budget(keysRender, 'high', 220, 200_000, '钥匙铺 120 帧');
  assert.ok(keysRender.medianMs <= 12, '钥匙铺帧时间中位数超出 12 ms');
  await marketShot(page, '07-keys-overview');
  const keysStopped = await exit('keys');
  await focusVenue(page, 'bazaar');
  await page.locator('.city-panel h2').filter({ hasText: '夜市' }).waitFor();
  await mapHint('bazaar', poolAt);
  await marketShot(page, '17-map-bazaar-hint');
  // 聚焦和转场耗时和机器相关，固定在闪光窗口开头。
  await setTime(poolAt + 100);
  await enterMarket(page, 'bazaar');
  await page.waitForFunction(pool => window.__debug.venue('bazaar').highlighted.includes(pool), rpc.v3Pool);
  await marketShot(page, '18-bazaar-stall-hint');
  assert.equal((await marketDebug(page, 'keys')).liveQuery.rounds, keysStopped);
  await openMarketReport(page, 'bazaar', '夜市榜单', rpc);
  assert.equal((await marketDebug(page, 'bazaar')).history.at(-1).data.count, 41);
  await marketShot(page, '06-bazaar-report');
  await escape(page);
  await exit('bazaar');
  await enterMarket(page, 'keys');
  await openMarketReport(page, 'keys', '安全小报', rpc);
  assert.equal((await marketDebug(page, 'keys')).history.at(-1).data.recycled, 1);
  await marketShot(page, '13-keys-report');
  await escape(page);
  await exit('keys');

  async function release(...ids) {
    await page.evaluate(() => window.__cityE2E.expireFx());
    await page.waitForFunction(ids => ids.every(id => window.__debug.place().scenes[id] === 'disposed'), ids);
    return sampleMemory(page);
  }
  const baseline = await release('bazaar', 'keys');
  const memory = {};
  for (const id of ['bazaar', 'keys']) {
    const samples = [baseline];
    for (let i = 0; i < 5; i++) {
      await enterMarket(page, id);
      await exit(id);
      samples.push(await release(id));
    }
    stableMemory(samples, id + ' 五次进出并释放资源');
    memory[id] = samples.map(({ geometries, textures }) => ({ geometries, textures }));
  }
  writeFileSync(marketShots + 'render-stats.json', JSON.stringify({
    viewport: desktop, frameSamplesPerVenue: 120, bazaar: bazaarRender, keys: keysRender, memory,
    gzip: { initialBytes: initialGzip, ...marketGzip },
  }, null, 2) + '\n');
  if (languageShots) {
    for (const id of ['arcade', 'post', 'workshop', 'exchange', 'mint']) {
      await open(page, '?place=' + id + '&lang=en');
      await settled(page, id);
      await visible(page, '[data-venue=' + id + ']');
      await page.waitForFunction(() => window.__debug.place().render?.calls > 0);
      await page.screenshot({ path: languageShots + '/' + id + '-en.png', scale: 'css', animations: 'disabled' });
    }
  }
}

async function verifyMarketCadence(page, rpc) {
  await page.clock.install({ time: new Date('2026-12-06T20:20:00Z') });
  await page.addInitScript(() => {
    let hidden = false;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    Object.defineProperty(document, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible' });
    window.__cityE2E.marketVisibility = value => { hidden = value; document.dispatchEvent(new Event('visibilitychange')); };
  });
  const samples = () => rpc.requests.filter(request => request.market);
  const sampled = id => page.waitForFunction(id => window.__debug.marketMap()?.samples[id]?.sampled, id);
  const visibility = hidden => page.evaluate(hidden => window.__cityE2E.marketVisibility(hidden), hidden);
  const seenHead = async () => page.waitForFunction(head => window.__debug.feed()?.lastBlock >= head, rpc.head);
  const query = async id => (await marketDebug(page, id)).liveQuery;
  const cursor = (id, block) => page.waitForFunction(([id, block]) => window.__debug.venue(id).liveQuery.cursor === block, [id, block]);
  const exit = async id => {
    await page.locator('[data-venue=' + id + '] > button').click();
    await settled(page, 'map');
    assert.equal((await query(id)).running, false);
  };

  await open(page, '?place=map&focus=bazaar&lang=zh');
  await settled(page, 'map');
  await seenHead();
  await sampled('bazaar');
  assert.equal(samples().length, 1, '选中的夜市优先抽样');
  await page.clock.fastForward(120_000);
  // 优先抽样完成后，轮询仍按原间隔切换到下一个场所。
  assert.ok(samples().length >= 1 && samples().length <= 2);
  await page.clock.fastForward(1000);
  await sampled('keys');
  assert.equal(samples().length, 2, '地图先抽样夜市与钥匙铺');
  for (const [id, [filter]] of [['gold', GOLD_FILTERS], ['apartments', APARTMENT_FILTERS], ['post', postMapSample.filters], ['dock', dockMapSample.filters]]) {
    await page.clock.fastForward(121_000);
    await sampled(id);
    const { address, topics } = samples().at(-1).arg;
    assert.deepEqual({ address, topics }, { address: filter.address, topics: filter.topics });
  }
  assert.equal(samples().length, 6, '地图每轮只查询一个场所');
  await page.clock.fastForward(121_000);
  await sampled('gallery');
  await page.clock.fastForward(121_000);
  await sampled('agents');
  assert.deepEqual(samples().at(-1).arg.address, AGENT_FILTERS[0].address);
  const firstSample = await page.evaluate(() => window.__debug.marketMap().samples.bazaar.at);
  await visibility(true);
  await page.clock.fastForward(240_000);
  assert.equal(samples().length, 7, '地图在后台四分钟期间没有专属抽样');
  await visibility(false);
  await page.clock.fastForward(121_000);
  await page.waitForFunction(at => window.__debug.marketMap().samples.bazaar.at > at, firstSample);
  assert.equal(samples().length, 8, '回到前台后恢复抽样');

  await enterMarket(page, 'bazaar');
  await cursor('bazaar', rpc.head);
  const normal = (await query('bazaar')).rounds;
  rpc.advance();
  await page.clock.fastForward(6500);
  await seenHead();
  assert.equal((await query('bazaar')).rounds, normal);
  await page.clock.fastForward(6500);
  await cursor('bazaar', rpc.head);
  assert.equal((await query('bazaar')).rounds, normal + 1, '正常轮询间隔约 12 秒');

  const rows = page.locator('[data-venue=bazaar] .venue-feed li[data-action]');
  const notice = page.locator('[data-venue=bazaar] .venue-feed > h3 + .venue-feed-notice');
  const rowCount = await rows.count();
  const tradeCount = (await marketDebug(page, 'bazaar')).score.count;
  let skipped = 0;
  for (let round = 1; round <= 2; round++) {
    const previous = (await query('bazaar')).cursor;
    rpc.overload();
    rpc.advance();
    await page.clock.fastForward(6500);
    await seenHead();
    await page.clock.fastForward(6500);
    await cursor('bazaar', rpc.head);
    const status = await query('bazaar');
    skipped += status.cursor - previous;
    assert.equal(status.skippedBlocks, skipped);
    assert.equal(status.busyRounds, round);
    assert.equal(status.maxRequestBytes, 36_000);
    assert.equal(await notice.filter({ hasText: /已跳过/ }).count(), 0);
    assert.equal(await rows.count(), rowCount);
    assert.equal((await marketDebug(page, 'bazaar')).score.count, tradeCount);
  }

  await exit('bazaar');
  const stopped = (await query('bazaar')).rounds;
  rpc.throttle();
  rpc.advance();
  await page.clock.fastForward(6500);
  await page.waitForFunction(() => window.__debug.city().level === 1);
  await enterMarket(page, 'bazaar');
  await cursor('bazaar', rpc.head);
  const degraded = (await query('bazaar')).rounds;
  assert.equal(degraded, stopped + 1);
  rpc.advance();
  await page.clock.fastForward(17_000);
  await seenHead();
  assert.equal((await query('bazaar')).rounds, degraded, '降级时经过正常间隔仍无新一轮');
  await page.clock.fastForward(8500);
  await cursor('bazaar', rpc.head);
  assert.equal((await query('bazaar')).rounds, degraded + 1, '降级轮询间隔约 24 秒');
  await exit('bazaar');
  const after = (await query('bazaar')).rounds;
  await enterMarket(page, 'keys');
  await cursor('keys', rpc.head);
  await exit('keys');
  const keysAfter = (await query('keys')).rounds;
  rpc.advance();
  await page.clock.fastForward(36_000);
  await seenHead();
  assert.equal((await query('bazaar')).rounds, after, '退出夜市的轮数保持不变');
  assert.equal((await query('keys')).rounds, keysAfter, '退出钥匙铺的轮数保持不变');
}

async function verifyGoldApartments(page, rpc) {
  mkdirSync(goldApartmentsShots, { recursive: true });
  await fxClock(page, Date.parse('2026-12-06T20:30:00Z'));
  await open(page, '?place=map&focus=gold&lang=zh');
  await settled(page, 'map');
  await page.waitForFunction(() => window.__debug.feed()?.lastBlock > 0);
  const shot = name => page.screenshot({ path: goldApartmentsShots + name + '.png', animations: 'disabled' });
  const venue = id => page.locator('[data-venue=' + id + ']');
  const debug = id => marketDebug(page, id);
  const moment = () => page.evaluate(() => Date.now());
  const wait = (id, predicate) => page.waitForFunction(predicate, id);
  const cursor = id => page.waitForFunction(([id, head]) => window.__debug.venue(id)?.liveQuery?.cursor === head, [id, rpc.head]);
  const row = (id, log) => venue(id).locator('li[data-action^="' + log.transactionHash + ':"] button');
  const exit = async id => {
    await venue(id).locator(':scope > button').click();
    await settled(page, 'map');
    assert.equal((await debug(id)).liveQuery.running, false);
  };
  const halt = (id, address) => {
    const count = () => rpc.requests.filter(request => JSON.stringify(request.arg?.address) === JSON.stringify(address)).length;
    const before = count();
    return async () => {
      assert.equal((await debug(id)).liveQuery.running, false);
      assert.equal(count(), before, id + ' 离场超过一轮后没有专属请求');
    };
  };
  const release = async ids => {
    await page.evaluate(() => window.__cityE2E.expireFx());
    await page.waitForFunction(ids => ids.every(id => window.__debug.place().scenes[id] === 'disposed'), ids);
    return sampleMemory(page);
  };

  await shot('13-map-gold-sign');
  await enterMarket(page, 'gold');
  await cursor('gold');
  const firstGold = (await debug('gold')).liveQuery;
  assert.equal((await debug('gold')).backfill.status, 'ready');
  assert.deepEqual([firstGold.rounds, firstGold.requests], [0, 0]);
  rpc.advance();
  let at = await moment();
  rpc.goldSwap(at, 42_612.37);
  const mint = rpc.goldTransfer(at, ZERO, whaleAddress(0x101), 120_000_000);
  const burn = rpc.goldTransfer(at, whaleAddress(0x102), ZERO, 87_654_321);
  const handoff = rpc.goldTransfer(at, whaleAddress(0x103), whaleAddress(0x104), 10_000_000);
  const small = rpc.goldTransfer(at, whaleAddress(0x105), whaleAddress(0x104), 9_999_999);
  const poolOut = rpc.goldTransfer(at, GOLD_POOLS[0], whaleAddress(0x104), 50_000_000);
  const poolIn = rpc.goldTransfer(at, whaleAddress(0x104), GOLD_POOLS[1], 50_000_000);
  await cursor('gold');
  await wait('gold', id => {
    const action = window.__debug.venue(id).animation;
    return action?.kind === 'mint' && action.progress > .4;
  });
  await shot('02-gold-mint');
  await wait('gold', id => {
    const action = window.__debug.venue(id).animation;
    return action?.kind === 'burn' && action.progress > .45;
  });
  await shot('03-gold-furnace');
  await wait('gold', id => {
    const animation = window.__debug.venue(id).animation;
    return animation?.kind === 'transfer' && animation.progress > .24;
  });
  await captureTransaction(page, 'gold', handoff.transactionHash);
  const goldActive = await sampleMarketFrames(page);
  await shot('04-gold-transfer');
  for (const event of [mint, burn, handoff]) assert.equal(await row('gold', event).count(), 1);
  for (const event of [small, poolOut, poolIn]) assert.equal(await row('gold', event).count(), 0);
  assert.equal(await marketRows(page, 'gold').count(), 4);
  assert.match(await venue('gold').locator('.venue-ticker').innerText(), /买入 · 0\.1 cirBTC/);
  assert.match(await venue('gold').locator('.venue-scoreboard').innerText(), /42,612\.37 USDC/);
  assert.match(await venue('gold').locator('.venue-scoreboard').innerText(), /成交\s*1/);
  await row('gold', handoff).click();
  assert.match(await venue('gold').locator('.venue-detail').innerText(), /0\.10000000 cirBTC/);
  await shot('05-gold-detail');
  await escape(page);
  await wait('gold', id => !window.__debug.venue(id).animation);
  await shot('01-gold-overview');
  await fixShot(page, '22-gold-overview');
  const gold = await sampleMarketFrames(page);

  rpc.advance();
  const swap = rpc.goldSwap(await moment(), 42_719.58);
  await cursor('gold');
  const afterSwap = await debug('gold');
  assert.equal(afterSwap.priceBoard, '42,719.58');
  assert.equal(await row('gold', swap).count(), 1);
  assert.equal(await row('gold', swap).getAttribute('title'), '42,719.58 USDC');
  assert.equal(await marketRows(page, 'gold').count(), 5);
  assert.deepEqual([afterSwap.score.trades, afterSwap.score.mints, afterSwap.score.burns, afterSwap.score.transfers], [2, 1, 1, 1]);
  assert.deepEqual([afterSwap.score.open, afterSwap.score.high, afterSwap.score.low, afterSwap.score.close]
    .map(value => value.toFixed(2)), ['42612.37', '42719.58', '42612.37', '42719.58']);
  assert.ok(afterSwap.liveQuery.rounds > firstGold.rounds);
  assert.equal(afterSwap.liveQuery.rounds, afterSwap.liveQuery.requests);
  const goldRequests = rpc.requests.filter(({ arg }) => JSON.stringify(arg?.address) === JSON.stringify(GOLD_FILTERS[0].address) &&
    Number(arg.toBlock) - Number(arg.fromBlock) + 1 !== 20);
  assert.equal(goldRequests.length, afterSwap.liveQuery.rounds);
  assert.ok(goldRequests.every(({ method, arg }) => method === 'eth_getLogs' && !arg.topics));
  await openMarketReport(page, 'gold', 'cirBTC 成交价简报', rpc);
  await shot('06-gold-report');
  await fixShot(page, '23-gold-report');
  await escape(page);
  await exit('gold');
  const goldStopped = halt('gold', GOLD_FILTERS[0].address);

  await focusVenue(page, 'apartments');
  await page.getByRole('heading', { name: '公寓楼', exact: true }).waitFor();
  await shot('14-map-apartments-sign');
  await mintEntry(page);
  await settled(page, 'apartments');
  await cursor('apartments');
  await shot('07-apartments-overview');
  assert.match(await venue('apartments').locator('.venue-scoreboard').innerText(), /— · 暂无样本/);
  assert.equal(await venue('apartments').locator('.venue-follow input').isChecked(), true);
  await fixShot(page, '24-apartments-empty');
  const apartmentCounters = (await debug('apartments')).liveQuery;
  assert.equal((await debug('apartments')).warmWindows, 0);

  // 选择容易在默认机位观察的窗位，跟随样本选择有室内剪影的窗。
  const addresses = Array.from({ length: 1500 }, (_, i) => whaleAddress(i + 1));
  const senderAt = slot => addresses.find(address => windowHash(address) === slot);
  const success = senderAt(292), failure = senderAt(366), sponsor = senderAt(336), arrival = senderAt(173);
  rpc.advance();
  at = await moment();
  const ok = rpc.operation(at, success);
  const failed = rpc.operation(at, failure, { success: false });
  await cursor('apartments');
  await wait('apartments', id => window.__debug.venue(id).flashing.length === 2);
  await page.waitForTimeout(200);
  await shot('08-apartments-success-failure');
  await row('apartments', failed).click();
  const details = venue('apartments').locator('.venue-detail');
  assert.match(await details.innerText(), /执行失败/);
  const failedWindow = await vaultField(details, '窗位').innerText();
  await shot('11-apartments-detail');
  await escape(page);
  const readWindow = async log => {
    await row('apartments', log).click();
    const text = await vaultField(details, '窗位').innerText();
    await escape(page);
    return text;
  };
  const successWindow = await readWindow(ok);

  rpc.advance();
  at = await moment();
  const sponsored = rpc.operation(at, sponsor, { paymaster: whaleAddress(0x6000) });
  const deployed = rpc.deploy(at, arrival);
  const again = rpc.operation(at, success);
  await cursor('apartments');
  await wait('apartments', id => window.__debug.venue(id).sponsored);
  await page.waitForTimeout(620);
  await shot('09-apartments-sponsored');
  await wait('apartments', id => window.__debug.venue(id).moving?.arrived);
  const apartmentActive = await sampleMarketFrames(page);
  await shot('10-apartments-van');
  await captureTransaction(page, 'apartments');
  for (const event of [ok, failed, sponsored, deployed, again]) assert.equal(await row('apartments', event).count(), 1);
  assert.equal(await readWindow(again), successWindow);
  const apartment = await debug('apartments');
  assert.deepEqual([apartment.score.operations, apartment.score.newResidents, apartment.occupied], [4, 1, 4]);
  assert.equal(apartment.score.sponsoredRate, .25);
  assert.equal(apartment.score.failureRate, .25);
  assert.ok(apartment.liveQuery.rounds > apartmentCounters.rounds);
  assert.equal(apartment.liveQuery.requests, apartment.liveQuery.rounds);
  assert.equal(apartment.warmWindows, 4);
  await goldStopped();

  await venue('apartments').getByLabel('跟随亮窗').check();
  rpc.advance();
  rpc.operation(await moment(), sponsor);
  await cursor('apartments');
  await wait('apartments', id => window.__debug.venue(id).following === 336);
  await page.waitForTimeout(1500);
  await shot('16-apartments-follow-window');
  await venue('apartments').getByLabel('跟随亮窗').uncheck();
  await openMarketReport(page, 'apartments', '入住报告', rpc);
  await shot('12-apartments-report');
  await escape(page);
  assert.equal((await debug('apartments')).score.operations, 0);
  await page.evaluate(() => window.__cityE2E.fxTime(Date.now() + 601_000));
  assert.equal((await debug('apartments')).warmWindows, 0, '十分钟后已活动的窗也恢复暗色');

  const existing = [success, failure, sponsor, arrival];
  const newcomers = addresses.filter(sender => !existing.includes(sender)).slice(0, 596);
  // 分批填满窗位，每轮响应都在专属查询的字节上限内。
  for (let i = 0; i < newcomers.length; i += 40) {
    rpc.advance();
    at = await moment();
    for (const sender of newcomers.slice(i, i + 40)) rpc.operation(at, sender);
    await cursor('apartments');
  }
  const filled = await debug('apartments');
  assert.equal(filled.occupied, 600);
  assert.equal(filled.liveQuery.skippedBlocks, 0);
  const apartments = await sampleMarketFrames(page);
  rpc.advance();
  const replacement = rpc.operation(await moment(), whaleAddress(0x7000));
  await cursor('apartments');
  assert.equal((await debug('apartments')).occupied, 600);
  assert.equal(await readWindow(replacement), failedWindow, '第 601 个住户接替最久未活跃的窗位');
  await exit('apartments');
  const apartmentsStopped = halt('apartments', ENTRY_POINT);

  // 离场后推进链头，给可能残留的计时器一整轮时间。
  rpc.advance();
  await page.waitForTimeout(12_500);
  await apartmentsStopped();

  for (const [label, sample, calls] of [
    ['金店默认机位', gold, 220], ['金店过户动画', goldActive, 220],
    ['公寓楼搬家动画', apartmentActive, 200], ['公寓楼满住默认机位', apartments, 200],
  ]) {
    budget(sample, 'high', calls, 200_000, label);
    assert.ok(sample.medianMs <= 12, label + '帧时间中位数应 ≤12 ms');
  }
  await release(['gold', 'apartments']);
  const memory = {};
  for (const id of ['gold', 'apartments']) {
    // 先走一趟同样的路线，预热地图首次接近场所时常驻的近景资源。
    await enterMarket(page, id);
    await exit(id);
    const samples = [await release([id])];
    for (let i = 0; i < 5; i++) {
      await enterMarket(page, id);
      await exit(id);
      samples.push(await release([id]));
    }
    stableMemory(samples, id + ' 五次进出并释放资源');
    memory[id] = samples.map(({ geometries, textures }) => ({ geometries, textures }));
  }

  writeFileSync(goldApartmentsShots + 'render-stats.json', JSON.stringify({
    viewport: desktop, frameSamplesPerVenue: 120, gold, goldActive, apartments, apartmentActive, memory,
    gzip: { initialBytes: initialGzip, ...goldApartmentsGzip },
  }, null, 2) + '\n');
}

async function captureTransaction(page, id, transaction) {
  const marker = page.locator('.venue-transaction-marker:visible').first();
  await marker.waitFor({ timeout: 6500 });
  if (!transaction) {
    await batchBShot(page, id + '-transaction');
    return;
  }
  // 先点短暂出现的光圈，再保存这一笔过户的截图。
  await marker.click({ force: true });
  const detail = page.locator('.venue-detail:visible');
  await detail.waitFor();
  await checkCompactDetails(page);
  assert.ok(await detail.locator('a[href*="' + transaction + '"]').count());
  await batchBShot(page, id + '-transaction');
  await escape(page);
}

async function clickFacility(page, venue, id, points = 'facilityPoints') {
  const at = await page.evaluate(([venue, id, points]) => window.__debug.venue(venue)[points]?.[id], [venue, id, points]);
  assert.ok(at?.length === 2, venue + ' 缺少交互点 ' + id);
  await page.mouse.move(...at);
  await page.locator('.venue-pick-tip').waitFor({ state: 'visible', timeout: 5000 });
  await page.mouse.click(...at);
}

async function verifyAmbient(page, id, people, cars, calls, triangles) {
  await fxClock(page, Date.now());
  const chinese = id === 'gold';
  await open(page, '?place=' + id + (chinese ? '&lang=zh' : ''));
  await settled(page, id);
  if (process.env.CITY_AMBIENT_BASELINE !== '1') {
    const hint = page.locator('.venue-ambient-hint');
    await hint.waitFor();
    assert.equal(await hint.textContent(), chinese ? '带光圈的是链上交易，其余人物和车辆是布景'
      : 'Glowing figures are on-chain transactions; everyone else is scenery.');
  }
  const entered = await page.evaluate(() => Date.now());
  const baseline = process.env.CITY_AMBIENT_BASELINE === '1';
  await page.waitForTimeout(baseline ? 2000 : 10_000);
  const render = await sampleMarketFrames(page);
  budget(render, 'high', calls, triangles, '环境帧 ' + id);
  if (baseline) return;

  const options = { animations: 'disabled' };
  const first = await page.screenshot({ ...options, path: batchBShots + id + '-idle.png' });
  await page.waitForTimeout(3000);
  const second = await page.screenshot({ ...options, path: batchBShots + id + '-idle-3s.png' });


  const activity = await marketDebug(page, id);
  assert.ok(activity.ambient.actors >= people, id + ' 背景人数不足');
  assert.ok(activity.ambient.moving >= people, id + ' 活动人数不足');
  const activityHint = page.locator('.venue-ambient-hint');
  assert.equal(await page.evaluate(() => localStorage.getItem('arc-venue-ambient-hint')), 'seen');
  assert.equal(await activityHint.count(), 0, '六秒后应移除布景提示');
  if (id === 'lighthouse') assert.equal(await page.locator('.venue-follow input').isChecked(), true);
  const framing = await page.evaluate(id => new Promise(resolve => {
    const people = [], cars = [];
    const until = performance.now() + 3000;
    function sample() {
      const view = window.__debug.ambientFraming(id);
      people.push(view.humans);
      cars.push(view.cars);
      if (performance.now() < until) requestAnimationFrame(sample);
      else resolve({ humans: Math.min(...people), cars: Math.min(...cars) });
    }
    requestAnimationFrame(sample);
  }), id);
  log('默认镜头的活动下限 ' + id, framing);
  assert.ok(framing.cars >= cars, id + ' 画面移动车辆不足');
  const inFrame = { mint: 5, bridge: 1, vault: 4, gold: 3, apartments: 4, lighthouse: 1, keys: 2 };
  assert.ok(framing.humans >= (inFrame[id] ?? 1), id + ' 画面活动人数或像素高度不足');
  const rows = page.locator('.venue-feed li button, .venue-feed-row');
  const ledgerRows = await rows.count();
  if (id === 'vending') {
    assert.equal(activity.animation.played, 0);
    assert.ok(activity.animation.dispensing.every(value => !value));
  }

  const diff = await screenshotDifference(page, first, second);
  log('环境活动量 ' + id, { ...activity.ambient, diff });
  assert.ok(diff > .005, '相隔三秒的截图变化须超过 0.5%');
  // 真实播放十秒以上，再用模拟时钟推进无事件时长。
  await page.evaluate(entered => window.__cityE2E.fxTime(entered + 60_000), entered);
  await page.waitForFunction(([id, minimum]) => window.__debug.venue(id).ambient.moving >= minimum, [id, people]);
  assert.equal(await rows.count(), ledgerRows);
  // 等角色走出遮挡或 HUD 覆盖区域，再点击其在画布上的投影。
  const target = await page.waitForFunction(id => window.__debug.ambientPoint(id), id, { timeout: 18_000 });
  const point = await target.jsonValue();
  await target.dispose();
  await page.mouse.click(...point);
  assert.equal(await page.locator('.venue-detail:visible').count(), 0);
  if (id === 'gold') {
    await open(page, '?place=vault&lang=en');
    await settled(page, 'vault');
    assert.equal(await activityHint.count(), 0, '重新进入不应再次提示');
  }
}

async function verifyQuietVenues(page) {
  const minimums = { agents: [9, 8], council: [28, 28], dock: [2, 2], gallery: [8, 8], launchpad: [4, 4] };
  const failures = [];
  const still = [];
  const canvas = page.locator('#gl');
  const directory = process.env.CITY_QUIET_SHOTS;
  for (const { id } of [...LAYOUT, BRIDGE_PLACE].filter(place => place.status === 'live')) {
    if (id === 'clock') {
      // 钟楼的默认机位在地图上，通过聚焦访问。
      await open(page, '?place=map&focus=clock&lang=zh');
      await settled(page, 'map');
      await page.locator('.city-panel h2').getByText('钟楼').waitFor();
      await page.locator('.city-flying').waitFor({ state: 'hidden' });
    } else {
      await open(page, '?place=' + id + '&lang=zh');
      await settled(page, id);
    }
    await page.waitForFunction(() => window.__debug.place().render?.calls > 0);
    // 保留默认镜头和画布尺寸，只比较 WebGL 画面。
    const hideHud = await page.addStyleTag({
      content: 'body *:not(:has(#gl)):not(#gl) { visibility: hidden !important; }',
    });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const first = await page.screenshot();
    await page.waitForTimeout(3000);
    const second = await page.screenshot();
    await hideHud.evaluate(style => style.remove());
    const diff = await screenshotDifference(page, first, second);
    const report = await page.evaluate(id => ({
      render: window.__debug.place().render,
      ambient: window.__debug.venue?.(id)?.ambient,
      framing: window.__debug.ambientFraming?.(id),
      point: window.__debug.ambientPoint?.(id),
    }), id);
    log('静止画面 ' + id, { diff, ...report });
    if (diff < .005) still.push(id);
    if (!minimums[id]) continue;
    const [people, tallEnough] = minimums[id];
    if (directory) await page.screenshot({ path: directory + '/' + id + '.png' });
    if (!(report.ambient?.actors >= people)) failures.push(id + ' 背景人数不足');
    if (!(report.framing?.humans >= tallEnough)) failures.push(id + ' 默认机位中达到 60 像素的人物不足');
    if (id === 'dock' && !(report.framing?.cars >= 2)) failures.push(id + ' 可见行驶集卡不足');
    if (!report.point) {
      failures.push(id + ' 找不到可用于悬停检查的背景人物');
      continue;
    }
    await page.mouse.move(...report.point);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    if (await canvas.evaluate(element => getComputedStyle(element).cursor) === 'pointer') {
      failures.push(id + ' 背景人物显示了手形光标');
    }
    await page.mouse.move(0, 0);
  }
  assert.deepEqual([...still.map(id => id + ' 画面变化低于 0.5%'), ...failures], []);
}

async function verifyFixedFacilities(page) {
  const ids = 'bazaar fx exchange gold lending workshop dock lighthouse bridge launchpad gallery arcade post apartments council cinema newsstand'.split(' ');
  const tip = page.locator('.venue-pick-tip:visible');
  const note = page.locator('.venue-facility-note:visible');
  for (const id of ids) {
    await open(page, '?place=' + id + '&lang=zh');
    await settled(page, id);
    await page.waitForFunction(() => window.__debug.place().render?.calls > 0);
    const coordinates = await page.evaluate(() => window.__cityE2E.facilityPoints());
    const facilities = await loadFixedFacilities(id);
    for (const { key, label, description, tab } of facilities) {
      const points = coordinates[key].flatMap(([x, y]) => [[x, y], [x - 22, y], [x + 22, y], [x, y + 16], [x, y - 16]]);
      const visiblePoints = await page.evaluate(points => points.filter(([x, y]) =>
        document.elementFromPoint(x, y)?.id === 'gl'), points);
      let found;
      for (const point of visiblePoints) {
        await page.mouse.move(...point);
        found = await tip.filter({ hasText: label.zh }).waitFor({ state: 'visible', timeout: 800 })
          .then(() => true, () => false);
        if (found) {
          await page.mouse.click(...point);
          break;
        }
      }
      assert.ok(found, id + '/' + key + ' 应能从默认机位悬停');
      assert.equal(await note.getAttribute('data-facility'), key, id);
      assert.equal(await note.locator('p').textContent(), description.zh, id);
      const tabs = page.locator('.venue-tabs button, .newsstand-tabs button');
      if (await tabs.count()) assert.equal(await tabs.nth(tab).getAttribute('aria-pressed'), 'true', id);
      if (id === 'cinema') assert.ok(await page.locator('.cinema-program').isVisible());
    }
    const { label, description } = facilities.at(-1);
    await page.locator('#langBtn').click();
    assert.equal(await note.locator('strong').textContent(), label.en, id);
    assert.equal(await note.locator('p').textContent(), description.en, id);
  }
}

function screenshotDifference(page, first, second) {
  return page.evaluate(async images => {
    const canvas = document.createElement('canvas');
    canvas.width = 1440;
    canvas.height = 900;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const [a, b] = await Promise.all(images.map(async png => {
      const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob());
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    }));
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) > 4 || Math.abs(a[i + 1] - b[i + 1]) > 4 ||
          Math.abs(a[i + 2] - b[i + 2]) > 4) changed++;
    }
    return changed / (canvas.width * canvas.height);
  }, [first, second].map(image => image.toString('base64')));
}

async function verifyPostScene(page, rpc) {
  mkdirSync(postShots, { recursive: true });
  const shot = name => page.screenshot({ path: postShots + name + '.png', animations: 'disabled' });
  await page.clock.install({ time: new Date('2026-12-07T10:15:00Z') });
  await open(page, '?place=post&lang=zh');
  await settled(page, 'post');
  const read = () => page.evaluate(() => {
    const { ambient, render, score } = window.__debug.venue('post');
    return { ambient, render, events: score.count };
  });
  const shell = page.locator('[data-venue=post]');
  await page.waitForFunction(() => window.__debug.venue('post').backfill.status === 'ready');
  const idle = await read();
  assert.equal(idle.events, 0);
  assert.ok(idle.ambient.actors >= 6 && idle.ambient.moving >= 4, '零事件背景活动不足');
  budget(idle.render, 'high', 220, 220_000, '邮局零事件渲染预算');
  assert.ok(idle.render.triangles >= 100_000, '邮局高档三角面不足');
  await page.waitForTimeout(6500);
  const first = await shot('07-idle-zh');
  await page.waitForTimeout(3000);
  const second = await shot('08-idle-zh-3s');
  const diff = await screenshotDifference(page, first, second);
  assert.ok(diff > .005, '邮局相隔三秒的截图变化须超过 0.5%');
  const idleLater = await read();
  assert.equal(idleLater.events, 0);
  assert.ok(idleLater.ambient.moving >= 4, '十秒后仍须有背景活动');
  // 取右侧排队区的人物，避开会挡住后台邮差的信袋。
  const target = await page.waitForFunction(() => {
    const { boardRight } = window.__debug.venue('post');
    return window.__debug.ambientPoint('post', { minX: boardRight });
  });
  await page.mouse.click(...await target.jsonValue());
  await target.dispose();
  assert.equal(await shell.locator('.venue-detail:visible').count(), 0);
  assert.equal(await shell.locator('.venue-facility-note:visible').count(), 0);
  await shot('09-bags-and-mail-slots');
  const sound = page.locator('#soundBtn');
  if (await sound.getAttribute('aria-pressed') !== 'true') await sound.click();
  await page.waitForFunction(() => window.__debug.audio().ctx === 'running' && window.__debug.audio().rms > .001);
  await sound.click();
  await page.waitForFunction(() => !window.__debug.audio().enabled && window.__debug.audio().ctx === 'suspended');
  await sound.click();
  await page.locator('#langBtn').click();
  await shell.getByRole('heading', { name: 'Mail log', exact: true }).waitFor();
  await shot('10-idle-en');

  await shell.getByRole('checkbox').check();
  rpc.deliver('outgoing');
  const marker = shell.locator('.venue-transaction-marker:visible');
  await page.waitForFunction(head => window.__debug.feed()?.head === head, rpc.head, { timeout: 10_000 });
  await page.waitForFunction(() => window.__debug.venue('post').letter?.phase === 'stamp', null, { timeout: 18_000 });
  budget((await read()).render, 'high', 220, 220_000, '邮局交易渲染预算');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 70));
  await shot('11-stamping');
  await round2Shot(page, 'post-letter-01-eur');
  assert.ok((await page.evaluate(() => window.__debug.venue('post').letter.size)) >= 1.48);
  await marker.click({ force: true });
  await page.clock.resume();
  const detail = shell.locator('.venue-detail:visible');
  await detail.waitFor();
  assert.match(await detail.innerText(), /EUR 14\.00/);
  await checkPostDetailLinks(shell, detail, 'Look up address');
  await shot('12-scene-detail-en');
  await escape(page);
  await page.waitForFunction(() => {
    const letter = window.__debug.venue('post').letter;
    return letter?.phase === 'sort' && letter.progress > .3 && letter.progress < .75;
  });
  budget((await read()).render, 'high', 220, 220_000, '邮局飞信预算');
  await round2BShot(page, 'post-letter-flight-en');
  await page.waitForFunction(() => window.__debug.venue('post').bags[0].lit);
  assert.ok(await page.evaluate(() => window.__debug.venue('post').bags[0].size > 1));
  await page.waitForFunction(() => window.__debug.venue('post').letter == null);
  for (const [index, currency] of ['USD', 'GBP'].entries()) {
    rpc.deliver('outgoing', currency);
    await page.waitForFunction(() => window.__debug.venue('post').letter?.phase === 'stamp', null, { timeout: 18_000 });
    await round2Shot(page, 'post-letter-0' + (index + 2) + '-' + currency.toLowerCase());
    await page.waitForFunction(() => window.__debug.venue('post').letter == null);
  }
  rpc.deliver('accounts');
  rpc.deliver('incoming');
  await page.waitForFunction(() => window.__debug.venue('post').letter?.phase === 'deliver', null, { timeout: 18_000 });
  await shot('13-delivery');
  await page.waitForFunction(() => window.__debug.venue('post').slots.lit);
  assert.equal(await page.evaluate(() => window.__debug.venue('post').cameraFollow), 'in');
  const drawerBounds = await shell.locator('.venue-drawer').boundingBox();
  assert.ok(await page.evaluate(() => window.__debug.venue('post').boardRight) < drawerBounds.x);
  await round2BShot(page, 'post-delivery-en');
  await page.waitForFunction(() => window.__debug.venue('post').letter?.phase === 'return');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 32));
  await round2BShot(page, 'post-signs-en');
  await page.locator('#langBtn').evaluate(button => button.click());
  await page.clock.runFor(34);
  await round2BShot(page, 'post-signs-zh');
  await page.clock.resume();
  await page.waitForFunction(() => !window.__debug.venue('post').cameraFollow);
  log('邮局零事件与点击验收', { ...idle.ambient, diff });
}

function postMock({ empty = false, at = Date.parse('2026-12-07T10:15:00Z') } = {}) {
  const fixture = JSON.parse(readFileSync(root + 'tests/fixtures/city/post.json'));
  const hex = n => '0x' + n.toString(16);
  const initialHead = empty ? 800 : 40_000;
  let head = initialHead, overflow = false, backfillGate, unlockBackfill;
  const mockLog = (log, index, block) => ({
    ...log, blockNumber: hex(block), logIndex: hex(index), blockTimestamp: hex(at / 1000),
    ...(postMapSample.matches(log) && { data: log.data.slice(0, -64) + at.toString(16).padStart(64, '0') }),
  });
  const letters = [...fixture.outgoing.slice(0, 16), ...fixture.incoming.slice(0, 2),
    ...fixture.outgoing.slice(16), ...fixture.incoming.slice(2)];
  const logs = empty ? [] : letters.map((log, index) => mockLog(log, index, initialHead - (index < 18 ? index : 40 + index)));
  if (!empty) logs.push(...fixture.accounts.map((log, index) => mockLog(log, 50 + index, initialHead - 18 - index)));
  if (!empty) {
    const order = fixture.intents[0];
    for (const [index, id] of [2, 2, 2, 3, 4].entries()) {
      const { topics } = order;
      logs.push(mockLog({ ...order, topics: [topics[0], topics[1], intentTopic(id), topics[3]] }, 60 + index, initialHead - index));
    }
  }
  const requests = [];
  return {
    requests,
    get head() { return head; },
    advance({ overload = false, blocks = 20 } = {}) { head += blocks; overflow = overload; },
    holdBackfill() { backfillGate = new Promise(resolve => { unlockBackfill = resolve; }); },
    releaseBackfill() { unlockBackfill?.(); backfillGate = null; },
    deliver(group, currency, amount) {
      const original = fixture[group][0];
      const code = currency && Buffer.from(currency).toString('hex').padEnd(64, '0');
      let { data } = original;
      if (code) data = data.slice(0, 194) + code + data.slice(258);
      if (amount != null) data = data.slice(0, 322) + amount.toString(16).padStart(64, '0') + data.slice(386);
      logs.push(mockLog({ ...original, data }, logs.length, ++head));
    },
    respond(method, [arg] = []) {
      if (method === 'eth_blockNumber') return hex(head);
      if (method === 'eth_getTransactionReceipt') return fixture.receipts.find(receipt => receipt.transactionHash === arg);
      if (method !== 'eth_getLogs') return;
      const size = Number(arg.toBlock) - Number(arg.fromBlock) + 1;
      const configured = [POST_FILTER, INTENT_FILTER, postMapSample.filters[0]]
        .find(filter => JSON.stringify(arg.address) === JSON.stringify(filter.address));
      const kind = configured === POST_FILTER ? size > 30 ? 'backfill' : 'live'
        : configured === INTENT_FILTER ? 'board' : configured ? 'map' : undefined;
      if (kind && JSON.stringify(arg.topics) !== JSON.stringify(configured.topics)) {
        throw new Error('邮局请求的主题过滤条件不符合预算配置');
      }
      const result = kind === 'live' && overflow ? [{ data: '0x' + '0'.repeat(36_000) }] : logs.filter(log =>
        Number(log.blockNumber) >= Number(arg.fromBlock) && Number(log.blockNumber) <= Number(arg.toBlock) &&
        (!arg.address || [arg.address].flat().includes(log.address)) &&
        (arg.topics ?? []).every((topic, index) => topic == null || [topic].flat().includes(log.topics[index])));
      if (kind) requests.push({ kind, size });
      if (kind === 'live') overflow = false;
      return kind === 'backfill' && backfillGate ? backfillGate.then(() => result) : result;
    },
  };
}

async function checkPostDetailLinks(shell, detail, lookupLabel) {
  const postWalletPattern = /0x[0-9a-f]{40}(?![0-9a-f])/i;
  const main = detail.locator(':scope > section').first();
  const lookup = main.getByRole('link', { name: lookupLabel, exact: true });
  const href = await lookup.getAttribute('href');
  const address = new URLSearchParams(href.slice(1)).get('addr');
  assert.match(address, postWalletPattern, '邮局详情缺少钱包地址');
  const wallet = main.locator('.hex-value').filter({ hasText: shortHex(address) });
  assert.equal(await wallet.getAttribute('title'), address);
  const tx = main.getByRole('link', { name: /^0x[0-9a-f]{6}…[0-9a-f]{4}$/i });
  const hash = await tx.getAttribute('title');
  assert.match(hash, /^0x[0-9a-f]{64}$/i);
  assert.equal(await tx.innerText(), shortHex(hash));
  assert.equal(await tx.getAttribute('href'), NETS.mainnet.tx + hash);
  assert.equal(await tx.getAttribute('target'), '_blank');
  assert.equal(await tx.getAttribute('rel'), 'noopener noreferrer');
  assert.doesNotMatch(await shell.locator('.venue-feed-row').allTextContents().then(rows => rows.join(' ')), postWalletPattern);
  assert.doesNotMatch(await shell.locator('.venue-ticker').textContent(), postWalletPattern);
  return { lookup, address, hash };
}

async function verifyPost(page, rpc) {
  mkdirSync(postShots, { recursive: true });
  page.setDefaultTimeout(20_000);
  await page.clock.install({ time: new Date('2026-12-07T10:05:00Z') });
  await page.addInitScript(() => {
    let hidden = false;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    window.__cityE2E.postVisibility = value => {
      hidden = value;
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  const shot = name => page.screenshot({ path: postShots + name + '.png', animations: 'disabled' });
  const address = /0x[0-9a-f]{40}(?![0-9a-f])/i;
  const assertPrivacy = async () => {
    assert.doesNotMatch(await page.locator('body').innerText(), address);
    assert.equal(await page.locator('[data-venue=post] a[href*="addr="]').count(), 0);
  };
  const requests = kind => rpc.requests.filter(request => request.kind === kind);
  const debug = () => page.evaluate(() => {
    const { liveQuery, boardQuery, backfill, render, period, score } = window.__debug.venue('post');
    return { liveQuery, boardQuery, backfill, render, period, score: { out: score.out, in: score.in, accounts: score.accounts } };
  });
  const waitCursor = () => page.waitForFunction(head => window.__debug.venue('post').liveQuery.cursor === head, rpc.head);

  await open(page, '?place=map&focus=courier&lang=zh');
  await settled(page, 'map');
  await visible(page, '.city-notice');
  assert.match(await page.locator('.city-notice').innerText(), /没有这个场所/);
  assert.equal(await page.locator('.city-pin[data-place=courier]').count(), 0);
  await focusVenue(page, 'post');
  const intro = page.locator('.city-panel');
  await intro.getByRole('heading', { name: '邮局', exact: true }).waitFor();
  await page.waitForFunction(head => window.__debug.feed()?.lastBlock === head, rpc.head);
  await page.waitForFunction(() => window.__debug.marketMap()?.samples.post?.sampled);
  assert.deepEqual(requests('map'), [{ kind: 'map', size: 20 }]);
  await page.clock.setSystemTime(new Date('2026-12-07T10:15:00Z'));
  assert.equal(await intro.locator('.city-metric').count(), 0);
  await page.locator('.city-broadcast-message').filter({ hasText: '邮局 · 近 20 块 18 封信（抽样）' }).waitFor();
  await shot('01-map-zh');
  await round2BShot(page, 'map-post-zh');
  await page.locator('#langBtn').click();
  await intro.getByRole('heading', { name: 'Post Office', exact: true }).waitFor();
  assert.equal(await intro.locator('.city-metric').count(), 0);
  await shot('02-map-en');
  await page.locator('#langBtn').click();
  assert.equal(requests('live').length + requests('backfill').length + requests('board').length, 0);

  rpc.holdBackfill();
  await mintEntry(page);
  await settled(page, 'post');
  const shell = page.locator('[data-venue=post]');
  await shell.getByRole('heading', { name: '收发流水', exact: true }).waitFor();
  assert.equal(await shell.getByText('正在取回…', { exact: true }).count(), 2);
  await round2Shot(page, 'post-loading-zh');
  rpc.releaseBackfill();
  await page.waitForFunction(() => window.__debug.venue('post').backfill.status === 'ready' &&
    window.__debug.venue('post').boardQuery.cursor != null);
  await waitCursor();
  const entry = await debug();
  assert.ok(entry.score.out >= 20 && entry.score.in >= 5 && entry.score.accounts >= 2);
  softBudget(entry.render, 220, 220_000, '邮局进场');
  assert.ok(entry.backfill.requests <= 4 && entry.backfill.bytes <= 120_000);
  assert.equal(entry.backfill.requests, requests('backfill').length);
  assert.deepEqual(requests('board'), [{ kind: 'board', size: 200 }]);
  assert.equal(entry.boardQuery.maxRequestBytes <= 36_000, true);
  const follow = shell.getByRole('checkbox');
  await follow.check();
  await follow.uncheck();
  await assertPrivacy();
  await shot('03-lobby-hud');
  assert.equal(await shell.locator('.venue-score-scope').count(), 0);
  await round2Shot(page, 'post-partial-scoreboard-zh');
  await shell.getByRole('button', { name: '深挖', exact: true }).click();
  await visible(page, '[data-venue=post] .post-ring');
  assert.equal(await shell.locator('.post-legend-dot').first().evaluate(dot => getComputedStyle(dot).backgroundColor), 'rgb(228, 184, 108)');
  await shell.getByRole('button', { name: '后台柜台告示板', exact: true }).click();
  const drawer = shell.locator('.venue-drawer');
  assert.match(await drawer.innerText(), /最近约 2 分钟内，用户在 App 里开的委托单次数（抽样）/);
  assert.match(await drawer.innerText(), /充值 · 3[\s\S]*提现 · 0[\s\S]*兑换 · 1[\s\S]*理财 · 0[\s\S]*借款 · 0[\s\S]*积分兑换 · 0/);
  await round2Shot(page, 'post-board-zh');
  await shell.getByRole('button', { name: '收发流水', exact: true }).click();
  const board = await page.evaluate(() => window.__debug.venue('post').boardPoint);
  await page.mouse.move(...board);
  await page.waitForFunction(() => window.__debug.venue('post').boardHovered);
  await page.mouse.click(...board);
  await shell.locator('.venue-tabs button[aria-pressed=true]').filter({ hasText: '后台柜台告示板' }).waitFor();
  await round2BShot(page, 'post-board-zh');
  assert.doesNotMatch(await drawer.innerText(), /返现/);
  await shell.getByRole('button', { name: '收发流水', exact: true }).click();

  await shell.locator('.venue-feed-row').first().click();
  const detail = shell.locator('.venue-detail');
  assert.match(await detail.innerText(), /寄出[\s\S]*EUR 14\.00[\s\S]*10:15:00[\s\S]*区块[\s\S]*40,000/);
  assert.doesNotMatch(await detail.innerText(), /Wirex/i);
  const { lookup, address: wallet, hash } = await checkPostDetailLinks(shell, detail, '查地址');
  const captureDir = process.env.CITY_POST_LINK_SHOTS;
  if (captureDir) {
    await page.screenshot({ path: captureDir + '/post-detail.png', animations: 'disabled' });
    const anatomy = detail.locator('.tx-anatomy');
    await anatomy.locator('summary').click();
    await anatomy.getByRole('link', { name: hash, exact: true }).waitFor();
    await anatomy.locator('ol li').first().waitFor();
    await page.screenshot({ path: captureDir + '/anatomy.png', animations: 'disabled' });
    await anatomy.locator('summary').click();
  }
  const url = page.url();
  await lookup.click();
  const panel = page.locator('#lookup:visible');
  await panel.waitFor();
  assert.equal(await panel.locator('input').first().inputValue(), wallet);
  assert.equal(page.url(), url);
  assert.equal(new URL(page.url()).searchParams.get('place'), 'post');
  await escape(page);
  await panel.waitFor({ state: 'hidden' });
  await detail.waitFor();
  await shot('04-detail-collapsed');
  await detail.getByText('技术细节', { exact: true }).click();
  assert.match(await detail.innerText(), /数据来自 Wirex 公开的合约，本项目与其无关联/);
  await shot('05-detail-expanded');
  // 详情里还有“整笔交易”折叠框，这里只看技术细节那一个。
  const technical = detail.locator('summary').filter({ hasText: '技术细节' });
  await technical.focus();
  await page.locator('#langBtn').evaluate(button => button.click());
  assert.equal(await detail.locator('details:not(.tx-anatomy) > summary').evaluate(summary => document.activeElement === summary && summary.parentElement.open), true);
  await page.locator('#langBtn').evaluate(button => button.click());
  await escape(page);

  for (let i = 0; i < 5; i++) {
    rpc.advance({ overload: i === 2, blocks: i > 2 ? 8 : 20 });
    await page.clock.fastForward(6200);
    await page.waitForFunction(head => window.__debug.feed()?.head === head, rpc.head);
    await page.clock.fastForward(6200);
    await waitCursor();
  }
  const settledPost = await debug();
  assert.equal(settledPost.liveQuery.busyRounds, 1);
  assert.equal(settledPost.liveQuery.maxRequestBytes, 36_000);
  assert.equal(requests('live').length, settledPost.liveQuery.rounds);
  assert.ok(requests('live').length <= 6 && requests('live').every(({ size }) => size <= 30));
  assert.equal(await shell.locator('.venue-feed-notice').filter({ hasText: /已跳过/ }).count(), 0);
  assert.equal(requests('board').length, 1);

  const noNetwork = [];
  const capture = request => {
    if (!['blob:', 'data:'].includes(new URL(request.url()).protocol) && !isReportChunk(request.url())) noNetwork.push(request.url());
  };
  await page.clock.setSystemTime(settledPost.period.end + 100);
  const report = shell.getByRole('button', { name: '邮戳统计', exact: true });
  await report.waitFor();
  assert.deepEqual((await debug()).score, { out: 0, in: 0, accounts: 0 });
  // 在常规轮询之间打开报告，单独检查报告生成的请求。
  page.on('request', capture);
  await report.evaluate(button => button.click());
  const image = page.locator('#report[data-venue-report]:not([hidden]) img[src^="blob:"]');
  await image.waitFor();
  assert.deepEqual(await image.evaluate(async element => {
    await element.decode();
    return [element.naturalWidth, element.naturalHeight];
  }), [1200, 675]);
  page.off('request', capture);
  assert.deepEqual(noNetwork, []);
  await assertPrivacy();
  await shot('06-postmark-report');
  await round2Shot(page, 'post-partial-report-zh');
  await escape(page);
  await page.locator('#langBtn').click();
  await shell.getByRole('button', { name: 'Postmark report', exact: true }).click();
  await image.waitFor();
  await shot('14-postmark-report-en');

  await page.evaluate(() => window.__cityE2E.postVisibility(true));
  await page.clock.fastForward(121_000);
  assert.equal(requests('live').length, settledPost.liveQuery.rounds);
  assert.equal(requests('board').length, 1);
  await page.evaluate(() => window.__cityE2E.postVisibility(false));
  await escape(page);
  await shell.locator(':scope > button').click();
  await settled(page, 'map');
  assert.equal((await debug()).liveQuery.running, false);
  assert.equal((await debug()).boardQuery.running, false);
  log('邮局离线读取及渲染预算', {
    backfill: { requests: entry.backfill.requests, bytes: entry.backfill.bytes }, liveRounds: settledPost.liveQuery.rounds,
    liveMaxBytes: settledPost.liveQuery.maxRequestBytes, boardBytes: entry.boardQuery.bytes,
    render: entry.render,
  });
}

async function checkHudHide(page) {
  const directory = root + 'output/hud-hide/';
  mkdirSync(directory, { recursive: true });
  const lang = page.locator('#langBtn');
  const shot = name => page.screenshot({ path: directory + name + '.png', animations: 'disabled' });
  const panel = (id, kind) => page.locator(`[data-venue=${id}] .venue-${kind}`);
  const toggle = (id, kind, label) => panel(id, kind).getByRole('button', { name: label, exact: true });

  async function capture(id, state, collapsed) {
    await shot(`${id}-${state}-zh`);
    await lang.click();
    await toggle(id, 'drawer', collapsed ? 'Show' : 'Hide').waitFor();
    if (collapsed) {
      assert.equal(await toggle(id, 'drawer', 'Show').innerText(), 'List ◂');
    }
    await shot(`${id}-${state}-en`);
    await lang.click();
    await toggle(id, 'drawer', collapsed ? '展开' : '收起').waitFor();
  }

  await page.clock.install({ time: new Date('2026-12-07T10:15:00Z') });
  await open(page, '?place=post&lang=zh');
  await settled(page, 'post');
  await page.waitForFunction(() => window.__debug.venue('post').backfill.status === 'ready');
  await toggle('post', 'ticker', '收起').waitFor();
  await capture('post', 'expanded', false);

  await toggle('post', 'ticker', '收起').press('Enter');
  await panel('post', 'ticker').locator('.venue-ticker-window').waitFor({ state: 'hidden' });
  await toggle('post', 'ticker', '展开').press('Space');
  await panel('post', 'ticker').locator('.venue-ticker-window').waitFor();
  await toggle('post', 'ticker', '收起').click();
  await toggle('post', 'scoreboard', '收起').click();
  await toggle('post', 'drawer', '收起').click();
  await panel('post', 'scoreboard').getByRole('heading').waitFor();
  await panel('post', 'scoreboard').locator('dl').waitFor({ state: 'hidden' });
  await panel('post', 'drawer').locator('.venue-feed').waitFor({ state: 'hidden' });
  assert.equal(await toggle('post', 'drawer', '展开').innerText(), '列表 ◂');
  const rail = await panel('post', 'drawer').boundingBox();
  assert.ok(rail.width < 45 && rail.height > rail.width);
  assert.equal(Math.round(rail.x + rail.width), desktop.width);
  await capture('post', 'collapsed', true);

  await escape(page);
  await settled(page, 'map');
  await page.locator('.city-pin[data-place=arcade]').click();
  await mintEntry(page);
  await settled(page, 'arcade');
  assert.equal(await toggle('arcade', 'scoreboard', '收起').getAttribute('aria-expanded'), 'true');
  assert.equal(await toggle('arcade', 'drawer', '收起').getAttribute('aria-expanded'), 'true');
  // 游戏厅记分牌没有数值行，按面板状态判断已展开。
  assert.equal(await panel('arcade', 'scoreboard').getAttribute('data-collapsed'), 'false');
  // 进场后列表默认展开，标题在首帧绘制后出现。
  await panel('arcade', 'drawer').getByRole('heading', { name: '小游戏', exact: true }).waitFor({ timeout: 5000 });
  await capture('arcade', 'expanded', false);

  await toggle('arcade', 'drawer', '收起').click();
  await page.mouse.click(...await arcadePoint(page, 'mars-roadster', 'body'));
  await panel('arcade', 'drawer').getByRole('heading', { name: 'Mars Roadster', exact: true }).waitFor();
  assert.equal(await toggle('arcade', 'drawer', '收起').getAttribute('aria-expanded'), 'true');
}

function arcadePoint(page, id, part) {
  return page.evaluate(([id, part]) => window.__debug.arcadePoint(id, part), [id, part]);
}

function arcadePlayLit(page) {
  return page.waitForFunction(() => window.__debug.venue('arcade').screenFrame % 15 < 4);
}

async function checkArcade(page, chunks) {
  await blockArcadeGamePopups(page);
  const shots = (interactionShots ?? root + 'output') + '/arcade-play2/';
  const mapShots = (interactionShots ?? root + 'output') + '/venue-arcade/';
  mkdirSync(shots, { recursive: true });
  const shot = name => page.screenshot({ path: shots + name + '.png', animations: 'disabled' });
  const context = page.context();
  const gameSites = /^https:\/\/(?:mars-roadster|yarrow-six)\.vercel\.app(?:\/|$)/;
  const yarrowUrl = 'https://yarrow-six.vercel.app/';
  const intercepted = [];
  await context.route(gameSites, route => {
    intercepted.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: '<title>Arcade E2E</title>' });
  });

  await open(page, '?place=map&lang=zh');
  await settled(page, 'map');
  const pin = page.locator('.city-pin[data-place=arcade]');
  await pin.waitFor();
  await pin.hover();
  await page.locator('.city-hover').getByRole('button', { name: /机器之间怎么付钱/ }).waitFor();
  assert.deepEqual(await page.locator('.city-hover dt').allTextContents(), ['这是什么', '放映']);
  await page.screenshot({ path: mapShots + '01-map-overview-zh.png', animations: 'disabled' });
  await pin.click();
  const panel = page.locator('.city-panel');
  await panel.waitFor();
  assert.equal(await panel.locator('.city-metric').count(), 0);
  await page.locator('.city-flying').waitFor({ state: 'hidden' });
  await page.screenshot({ path: mapShots + '02-map-intro-zh.png', animations: 'disabled' });
  await page.locator('#langBtn').click();
  assert.equal(await panel.locator('.city-metric').count(), 0);
  await page.screenshot({ path: mapShots + '03-map-intro-en.png', animations: 'disabled' });
  await page.locator('#langBtn').click();
  // 悬停场所会按设计预取室内分块（venue-asset-prefetch），这里不再断言分块尚未加载。

  await panel.locator('.city-primary').click();
  await settled(page, 'arcade');
  const debug = () => page.evaluate(() => window.__debug.venue('arcade'));
  await page.waitForFunction(() => window.__debug.venue('arcade')?.ambient.moving >= 3);
  const snapshot = await debug();
  budget(snapshot.render, 'high', 200, 200_000, '游戏厅渲染预算');
  assert.ok(snapshot.render.triangles >= 60_000);
  assert.deepEqual(snapshot.cabinets, { total: arcadeSlots, playable: arcadeGames.length, comingSoon: arcadeEmptyIds.length });
  assert.deepEqual(snapshot.fortune, ['yarrow']);
  const shell = page.locator('[data-venue=arcade]');
  const point = (id, part) => arcadePoint(page, id, part);
  const screenIds = [...arcadeGames.map(({ id }) => id), ...arcadeEmptyIds, ...arcadeBooths.map(({ id }) => id)];
  const positions = await Promise.all(screenIds.map(id => point(id)));
  assert.ok(positions.at(-1)[0] > Math.max(...positions.slice(0, -1).map(([x]) => x)), '占卜亭屏幕应在最右侧');
  assert.equal(await shell.locator('.arcade-direct-play').count(), 0, '不再使用浮动 PLAY 按钮');
  assert.equal(await shell.locator('.venue-feed-row').count(), arcadeEntries.length);
  assert.equal(await shell.locator('.venue-ticker,.venue-shift-report').count(), 0);
  await shell.getByRole('button', { name: '街机列表', exact: true }).waitFor();
  await shell.getByRole('heading', { name: '小游戏', exact: true }).waitFor();
  const fortune = shell.locator('.venue-feed').filter({ has: page.getByRole('heading', { name: '占卜', exact: true }) });
  await fortune.getByRole('button', { name: /Yarrow/ }).first().waitFor();
  assert.deepEqual(await shell.locator('.venue-feed h3').allTextContents(), ['小游戏', '占卜']);
  await fortune.getByText('0.05 USDC', { exact: false }).waitFor();
  assert.equal(await shell.getByText('看介绍 →', { exact: true }).count(), arcadeEntries.length);
  await arcadePlayLit(page);
  await shot('overview-zh');
  if (interactionShots) {
    await shot('arcade-overview-zh');
    await shot('arcade-list-zh');
  } else {
    await round2BShot(page, 'arcade-overview-zh');
    await round2Shot(page, 'arcade-list-zh');
  }
  await page.locator('#langBtn').click();
  await shell.getByRole('button', { name: 'Cabinet list', exact: true }).waitFor();
  assert.deepEqual(await shell.locator('.venue-feed h3').allTextContents(), ['Games', 'Fortune']);
  await arcadePlayLit(page);
  await shot('overview-en');
  await page.locator('#langBtn').click();

  const detail = shell.locator('.venue-detail');
  const dialog = page.getByRole('dialog', { name: '合成大牛马', exact: true });
  const back = dialog.getByRole('button', { name: '← 回到游戏厅', exact: true });
  const focus = id => page.waitForFunction(id => window.__debug.venue('arcade').framed === id, id);
  const niuma = await point('niuma');
  await page.mouse.move(...niuma);
  const hovered = () => page.evaluate(() => {
    const hovered = document.elementFromPoint(...window.__debug.arcadePoint('niuma'));
    return getComputedStyle(hovered).cursor;
  });
  await page.locator('.venue-pick-tip').waitFor({ state: 'visible' });
  assert.equal(await hovered(), 'pointer', '总览的牛马屏幕应可悬停');
  await arcadePlayLit(page);
  await shot('hover-niuma-zh');
  await page.mouse.click(...niuma);
  await dialog.waitFor({ timeout: 5000 });
  assert.equal(await detail.count(), 0);
  await back.click();
  await focus(null);

  await page.mouse.click(...await point('mars-roadster', 'body'));
  await detail.getByRole('heading', { name: 'Mars Roadster', exact: true }).waitFor({ timeout: 5000 });
  await detail.getByRole('button', { name: '去玩 →', exact: true }).waitFor();
  await focus('mars-roadster');
  budget((await debug()).render, 'high', 200, 200_000, '游戏厅街机特写预算');
  await page.mouse.move(...await point('niuma'));
  assert.equal(await hovered(), 'pointer', 'Mars Roadster 特写仍能悬停牛马屏幕');
  await page.mouse.click(...await point('niuma'));
  await dialog.waitFor({ timeout: 5000 });
  assert.equal(await detail.count(), 0);
  await back.click();
  await focus(null);

  await page.mouse.click(...await point('yarrow', 'body'));
  await detail.getByText('每次 0.05 USDC（Arc 主网）').waitFor({ timeout: 5000 });
  await focus('yarrow');
  budget((await debug()).render, 'high', 200, 200_000, '游戏厅占卜亭特写预算');
  await arcadePlayLit(page);
  await shot('fortune-closeup-zh');
  await page.locator('#langBtn').click();
  await detail.getByText('0.05 USDC per reading (Arc mainnet)').waitFor();
  await page.locator('#langBtn').click();

  // 保持真实帧循环，确认停留期间从未请求游戏域名。
  const frame = (await debug()).screenFrame;
  await page.waitForTimeout(30_000);
  assert.deepEqual(intercepted, []);
  assert.ok((await debug()).screenFrame > frame);
  assert.ok((await debug()).ambient.moving >= 3);

  const original = page.url();
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    point('yarrow').then(coords => page.mouse.click(...coords)),
  ]);
  await popup.waitForURL(yarrowUrl);
  assert.equal(await popup.evaluate(() => window.opener), null);
  assert.equal(page.url(), original);
  assert.deepEqual(intercepted, [yarrowUrl]);
  await popup.close();

  await page.waitForFunction(() => window.__debug.venue('arcade').framed === null);
  const marsUrl = 'https://mars-roadster.vercel.app/';
  const [marsPopup] = await Promise.all([page.waitForEvent('popup'), point('mars-roadster').then(coords => page.mouse.click(...coords))]);
  await marsPopup.waitForURL(marsUrl);
  assert.deepEqual(await marsPopup.evaluate(() => [window.opener, document.referrer]), [null, '']);
  assert.deepEqual(intercepted, [yarrowUrl, marsUrl]);
  assert.equal(page.url(), original);
  assert.equal(await detail.count(), 0);
  assert.equal((await debug()).focused, null);
  await marsPopup.close();

  await shell.locator(':scope > button').click();
  await settled(page, 'map');
  const paused = (await debug()).screenFrame;
  await page.waitForTimeout(400);
  assert.equal((await debug()).screenFrame, paused);
  assert.equal((await debug()).focused, null);
  await focusVenue(page, 'arcade');
  await page.locator('.city-panel .city-primary').click();
  await settled(page, 'arcade');
  assert.equal(await detail.count(), 0);
  assert.equal((await debug()).framed, null);
  const coming = await point(arcadeEmptyIds.at(-1));
  await page.mouse.move(...coming);
  assert.notEqual(await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, coming), 'pointer');
  await page.mouse.click(...coming);
  assert.equal((await debug()).focused, null);
  assert.equal(await detail.count(), 0);
  assert.equal(await dialog.count(), 0);
  assert.deepEqual(intercepted, [yarrowUrl, marsUrl]);

  await page.mouse.click(...await point(arcadeEmptyIds.at(-1), 'body'));
  await shell.getByText('即将上架，敬请期待').waitFor({ timeout: 5000 });
}

async function checkNiuma(page) {
  await blockArcadeGamePopups(page);
  const shots = (interactionShots ?? root + 'output') + '/arcade-niuma/';
  const shot = (name, style) => page.screenshot({ path: shots + name + '.png', animations: 'disabled', style });
  const context = page.context();
  const external = [];
  const gameRequests = [];
  // 只把父页的城市 RPC 引到本地夹具，iframe 里的请求全部按原样检查。
  await context.addInitScript(origins => {
    if (window !== window.top) return;
    const fetch = window.fetch;
    window.fetch = (input, init) => origins.includes(new URL(input, location.href).origin)
      ? fetch('/__arcade-rpc', init) : fetch(input, init);
  }, [...rpcOrigins]);
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) {
      external.push(url.href);
      return route.abort();
    }
    if (url.pathname.startsWith('/games/')) gameRequests.push(url.pathname);
    if (url.pathname === '/__arcade-rpc') {
      const { id, method } = route.request().postDataJSON();
      assert.ok(Object.hasOwn(mock, method), '缺少 RPC 模拟响应 ' + method);
      return route.fulfill({ json: { jsonrpc: '2.0', id, result: mock[method] } });
    }
    return route.fallback();
  });

  for (const [lang, name, play, back] of [
    ['zh', '合成大牛马', '开始玩 →', '← 回到游戏厅'],
    ['en', 'Workhorse Merge', 'Start playing →', '← Back to arcade'],
  ]) {
    const previousGameRequests = gameRequests.length;
    await open(page, '?place=arcade&lang=' + lang);
    await settled(page, 'arcade');
    const shell = page.locator('[data-venue=arcade]');
    const detail = shell.locator('.venue-detail');
    const counter = arcadeCounter(lang);
    await shell.locator('.venue-scoreboard').getByText(counter, { exact: false }).waitFor();
    await page.mouse.click(...await arcadePoint(page, 'niuma', 'body'));
    await detail.getByRole('heading', { name, exact: true }).waitFor();
    await page.waitForFunction(() => window.__debug.venue('arcade').framed === 'niuma');
    assert.equal(gameRequests.length, previousGameRequests, '介绍卡须保持按需加载');
    if (lang === 'zh') {
      await page.waitForFunction(() => window.__debug.venue('arcade').screenFrame % 90 < 18);
      await shot('01-cabinet-zh', '[data-venue=arcade] .venue-drawer { visibility: hidden; }');
      await page.waitForFunction(() => {
        const phase = window.__debug.venue('arcade').screenFrame % 90;
        return phase >= 39 && phase < 47;
      });
      await shot('02-detail-zh');
    }
    const playButton = detail.getByRole('button', { name: play, exact: true });
    await playButton.waitFor();
    if (lang === 'zh') await playButton.click();
    else await page.mouse.click(...await arcadePoint(page, 'niuma'));
    const dialog = page.getByRole('dialog', { name, exact: true });
    await dialog.getByRole('status').filter({ hasText: lang === 'zh' ? '新标签页被拦截，已在本页打开。' : 'New tab blocked. The game opened here instead.' }).waitFor();
    const frame = dialog.locator('iframe');
    const backButton = dialog.getByRole('button', { name: back, exact: true });
    await dialog.frameLocator('iframe').getByRole('heading', { name, exact: true }).waitFor();
    assert.equal(await frame.getAttribute('src'), 'games/niuma/index.html?lang=' + lang);
    assert.equal(await frame.getAttribute('allow'), 'fullscreen');
    await page.waitForFunction(() => document.activeElement === document.querySelector('.minigame iframe'));
    const loadedFrame = await frame.elementHandle();
    const paused = await page.evaluate(() => ({
      frame: window.__debug.venue('arcade').screenFrame, ...window.__debug.minigame(),
    }));
    assert.equal(paused.open, true);
    assert.equal(paused.id, 'niuma');
    await shot(lang === 'zh' ? '03-game-zh' : '04-game-en');
    assert.equal(await page.evaluate(() => window.__debug.venue('arcade').screenFrame), paused.frame);
    if (lang === 'zh') await backButton.click();
    else {
      await backButton.focus();
      await escape(page);
    }
    await page.locator('.minigame, iframe[src*="games/niuma"]').waitFor({ state: 'detached' });
    assert.equal(await loadedFrame.getAttribute('src'), 'about:blank');
    await loadedFrame.dispose();
    await shell.locator('.venue-feed-row').filter({ hasText: name }).waitFor();
    assert.equal((await place(page)).current, 'arcade');
    assert.equal((await place(page)).scenes.arcade, 'active');
    assert.equal(await page.evaluate(() => window.__debug.minigame().open), false);
    await page.waitForFunction(frame => {
      const arcade = window.__debug.venue('arcade');
      return arcade.screenFrame > frame && arcade.framed === null;
    }, paused.frame);
    assert.ok(gameRequests.length > previousGameRequests);

    await page.mouse.click(...await arcadePoint(page, 'niuma'));
    await dialog.frameLocator('iframe').getByRole('heading', { name, exact: true }).waitFor({ timeout: 5000 });
    assert.equal(await detail.count(), 0);
    assert.equal(await page.evaluate(() => window.__debug.venue('arcade').focused), null);
    await backButton.click();
  }
  assert.deepEqual(external, [], '游戏厅内嵌流程有外部请求');
}

// 保留旧弹层的验收场景，模拟浏览器拦截站内街机的新标签。
async function blockArcadeGamePopups(page) {
  await page.addInitScript(() => {
    const open = window.open;
    window.open = (url, ...args) => ['niuma', 'sorter', 'chain-beat'].includes(new URL(url, location.href).searchParams.get('play'))
      ? null : open.call(window, url, ...args);
  });
}

function sorterDebug(page) {
  return page.evaluate(() => window.__debug.minigame());
}

function sorterWait(page, check, arg) {
  return page.waitForFunction(check, arg, { polling: 50, timeout: 18_000 }).catch(async error => {
    const snapshot = await page.evaluate(() => {
      const debug = window.__debug;
      const game = debug?.minigame(), feed = debug?.feed(), place = debug?.place();
      const root = document.querySelector('.sorter');
      return { place: place?.current, net: place?.route?.params?.net, head: feed?.head, level: feed?.level,
        id: game?.id, open: game?.open, phase: game?.state?.phase, tick: game?.state?.tick,
        letters: game?.state?.letters, requests: game?.requests, bytes: game?.bytes,
        hidden: document.hidden, focus: document.activeElement?.className, domPhase: root?.dataset.phase,
        screen: (root?.innerText ?? document.querySelector('[data-venue=arcade] .venue-detail')?.innerText)?.slice(0, 260) };
    });
    log('邮差等待超时', snapshot);
    throw error;
  });
}

// DOM 与 three.js 共用场景画布的坐标系。直接比较包围盒，能抓到只挡住半截车尾的情况。
function overlapsSorterTrain(box, canvas, train) {
  return box.x < canvas.x + train.right && box.x + box.width > canvas.x + train.left &&
    box.y < canvas.y + train.bottom && box.y + box.height > canvas.y + train.top;
}

async function checkSorterBoard(game, state) {
  const rows = await game.locator('.sorter-ranking .sorter-rank-row').evaluateAll(nodes => nodes.map(node => ({
    id: Number(node.dataset.id), text: node.innerText, y: node.getBoundingClientRect().top,
    place: Number(node.querySelector('.sorter-position').textContent),
    score: Number(node.querySelector('b').textContent.replaceAll(',', '')),
    tail: Number(node.querySelector('.sorter-rank-tail').textContent),
  })).sort((a, b) => a.y - b.y));
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.map(row => row.id), state.ranking);
  for (const [i, row] of rows.entries()) {
    const car = state.cars.find(c => c.id === row.id);
    assert.equal(row.place, i + 1);
    assert.equal(row.place, car.rank);
    assert.equal(row.score, car.banked);
    assert.equal(row.tail, car.tail);
    assert.ok(row.text.includes(car.name), '排名榜遗漏车名 ' + car.name);
    if (i) assert.ok(rows[i - 1].score >= row.score, '排名应按已存分数降序');
  }
}

async function checkSorter(page, chunks, rpc, lang) {
  await blockArcadeGamePopups(page);
  const zh = lang === 'zh';
  const name = zh ? '极速邮差' : 'Mail Rush';
  const shot = step => page.screenshot({
    path: (interactionShots ?? root + 'output') + '/arcade-sorter/' + lang + '-' + step + '.png', animations: 'disabled',
  });
  await page.clock.install({ time: new Date('2026-12-07T10:15:10Z') });
  await open(page, '?place=arcade&capture&seed=1&lang=' + lang);
  await settled(page, 'arcade');
  const shell = page.locator('[data-venue=arcade]');
  const detail = shell.locator('.venue-detail');
  await shell.locator('.venue-feed-row').filter({ hasText: name }).click();
  await detail.getByRole('heading', { name, exact: true }).waitFor();
  await sorterWait(page, () => window.__debug.venue('arcade').framed === 'sorter');
  const sorterChunk = /\/sorter-[^/]+\.js$/;
  assert.equal([...chunks].some(path => sorterChunk.test(path)), false);
  assert.match(await detail.innerText(), zh ? /长龙/ : /tail/i);

  const dialog = page.getByRole('dialog', { name, exact: true });
  const game = dialog.locator('.sorter');
  async function assertPrivacy() {
    const text = await dialog.innerText();
    assert.doesNotMatch(text, /0x[0-9a-f]{40,}|\b987[.,]65\d*/i);
    assert.doesNotMatch(text, /\b(?:(?:EUR|USD|GBP|SGD|USDC)\s+\d+[.,]\d{2,}|\d+[.,]\d{2,}\s+(?:EUR|USD|GBP|SGD|USDC))\b/i);
  }

  rpc.holdBackfill();
  try {
    await detail.getByRole('button', { name: zh ? '开始玩 →' : 'Start playing →', exact: true }).click();
    await game.getByText(zh ? '正在读取邮局信件…' : 'Reading mail from the post office…', { exact: true }).waitFor();
    assert.equal(await game.locator('button:visible').count(), 0);
    assert.doesNotMatch(await game.innerText(), /怎么玩|开始分拣|练习|How to play|Start sorting|Practice/i);
    await sorterWait(page, () => window.__debug.minigame().state?.phase === 'loading');
    await page.keyboard.press('Space');
    await sorterWait(page, () => window.__debug.minigame().state?.phase === 'loading');
  } finally {
    rpc.releaseBackfill();
  }
  await sorterWait(page, () => window.__debug.minigame().state?.tick > 0);
  const start = await sorterDebug(page);
  assert.equal(start.open, true);
  assert.equal(start.id, 'sorter');
  assert.equal(start.state.phase, 'playing');
  assert.equal(start.state.cars.length, 8);
  assert.ok(start.state.timeLeft > 175 && start.state.timeLeft <= 180);
  assert.ok(Math.abs(start.state.timeLeft + start.state.time - 180) < 1e-5);
  assert.deepEqual(start.state.cars.filter(c => c.id).map(c => c.name), zh
    ? ['卷王', '截胡王', '老油条', '飙车仔', '佛系大叔', '夜猫子', '愣头青']
    : ['Grinder', 'Interceptor', 'Old Fox', 'Speed Kid', 'Chill Uncle', 'Night Owl', 'Hothead']);
  assert.ok(start.state.letters > 0);
  assert.ok([...chunks].some(path => sorterChunk.test(path)));
  assert.ok(start.requests >= 1 && start.requests <= 4);
  assert.ok(start.bytes > 0 && start.bytes <= 120_000);
  softBudget(start.render, 200, 200_000, name);
  await assertPrivacy();
  assert.doesNotMatch(await game.innerText(), /怎么玩|开始分拣|练习|How to play|Start sorting|Practice/i);
  const controls = await game.locator('.sorter-controls').innerText();
  assert.match(controls, /WASD/i);
  assert.match(controls, zh ? /空格/ : /space/i);
  assert.match(controls, zh ? /鼠标/ : /mouse/i);
  assert.match(controls, /shift/i);
  assert.doesNotMatch(await game.innerText(), /保级差|淘汰线|Relegation|Elimination line/i);
  const stage = await game.locator('canvas').first().boundingBox();
  const board = game.locator('.sorter-ranking');
  const anchor = await board.boundingBox();
  assert.ok(anchor.x > stage.x + stage.width * .65 && anchor.y < stage.y + stage.height * .22);
  assert.equal(await board.evaluate(node => getComputedStyle(node).pointerEvents), 'none');

  const step = (frames, until) => page.evaluate(([frames, until]) => {
    window.__debug.sorterStep(frames, until);
    return window.__debug.minigame().state;
  }, [frames, until]);
  const jump = moment => page.evaluate(moment => {
    window.__debug.sorterJump(moment);
    return window.__debug.minigame().state;
  }, moment);
  const startFrame = await step(1);
  await checkSorterBoard(game, startFrame);
  const onScreen = point => point.left > 0 && point.left < 100 && point.top > 0 && point.top < 100;
  assert.equal(startFrame.view.cars.filter(onScreen).length, 8, '开局俯视应看见全部车队');
  await shot('01-start');
  const frame = await page.evaluate(() => window.__debug.venue('arcade').screenFrame);

  // 键盘事件通过实际输入处理器进入固定步循环，逐步读取速度，排除浏览器调度抖动。
  const drive = await jump('drive');
  await page.keyboard.down('d');
  await page.keyboard.down('Space');
  const accelerated = await page.evaluate(() => Array.from({ length: 9 }, () => {
    window.__debug.sorterStep(1);
    const { player } = window.__debug.minigame().state;
    return player.speed / player.topSpeed;
  }));
  await page.keyboard.up('d');
  const firstFast = accelerated.findIndex(ratio => ratio >= 1.5);
  assert.ok(firstFast >= 0, '加速 0.15 秒内应达到普通最高速 1.5 倍');
  assert.ok((await sorterDebug(page)).state.player.x > drive.player.x + .5, '键盘驾驶应移动车辆');

  // 保持加速，用四个实际方向键绕圈。快线每八个物理步换向，保证漂移转向持续蓄力。
  await page.keyboard.down('Shift');
  const turns = ['s', 'a', 'w', 'd'];
  let drifting;
  for (let i = 0; i < 15; i++) {
    const key = turns[i % 4];
    await page.keyboard.down(key);
    drifting = await step(8);
    await page.keyboard.up(key);
  }
  assert.equal(drifting.cars[0].drift.tier, 3);
  assert.ok(drifting.cars[0].boosting);
  await game.locator('.sorter-drift[data-tier="3"]').waitFor();
  await game.locator('.sorter-speed-lines').waitFor();
  await page.keyboard.up('Space');
  await page.keyboard.up('Shift');
  const release = await page.evaluate(() => Array.from({ length: 84 }, () => {
    window.__debug.sorterStep(1);
    const { player } = window.__debug.minigame().state;
    return player.speed / player.topSpeed;
  }));
  const minDrift = Math.min(...release);
  assert.ok(minDrift >= 1.45, '松开紫档后 1.4 秒内的最低实速为 ' + minDrift);
  const bend = await jump('drift');
  assert.equal(bend.cars[0].drift.tier, 3);
  await shot('02-purple-drift');
  log(name + ' 键盘手感', { boostMs: Math.round((firstFast + 1) * 1000 / 60), boostAt150ms: accelerated.at(-1),
    driftSeconds: release.length / 60, minDrift });
  await jump('drive');
  await page.mouse.move(stage.x + stage.width * .69, stage.y + stage.height * .60);
  await page.mouse.down({ button: 'left' });
  const mouseBoost = await step(9);
  assert.ok(mouseBoost.player.boosting && mouseBoost.player.speed >= mouseBoost.player.topSpeed * 1.5);
  await page.mouse.up({ button: 'left' });
  assert.equal((await step(1)).player.boosting, false, '松开左键应退出手动加速');
  await page.mouse.move(stage.x + stage.width * .45, stage.y + stage.height * .28);
  await page.mouse.down({ button: 'right' });
  assert.ok((await step(1)).player.drift.seconds > 0, '按住右键转向应开始漂移计时');
  await page.mouse.up({ button: 'right' });
  assert.equal((await step(1)).player.drift.seconds, 0);
  // 回到全场开局视角，使随后真实注入的金信同时具有可验证的场内标签和边缘箭头。
  await escape(page);
  await game.getByRole('button', { name: zh ? '重新开始' : 'Restart', exact: true }).click();
  await step(1);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await sorterWait(page, () => window.__debug.minigame().state.phase === 'paused');
  await game.getByRole('button', { name: zh ? '继续' : 'Resume', exact: true }).click();
  await sorterWait(page, () => window.__debug.minigame().state.phase === 'playing');
  await escape(page);
  const pauseCard = game.locator('.sorter-card[data-phase=paused]');
  assert.match(await pauseCard.innerText(), /WASD/i);
  assert.match(await pauseCard.innerText(), /Shift/i);
  const paused = (await sorterDebug(page)).state;
  assert.equal(paused.phase, 'paused');
  assert.equal(await game.locator('.sorter-feedback').isVisible(), false);
  const mute = dialog.locator('.minigame-mute');
  const enabled = await page.evaluate(() => window.__debug.audio().enabled);
  await mute.click();
  assert.equal(await page.evaluate(() => window.__debug.audio().enabled), !enabled);
  await mute.click();
  assert.equal(await page.evaluate(() => window.__debug.audio().enabled), enabled);

  // 暂停期间仍有实时查询，计时和车辆停在同一物理步。
  rpc.deliver('outgoing', 'GBP', 987_654_321_987_000_000_000n);
  await page.clock.fastForward(13_000);
  await sorterWait(page, () => window.__debug.feed()?.head >= 40_001);
  await page.clock.fastForward(12_100);
  const polled = await sorterDebug(page);
  assert.equal(polled.state.tick, paused.tick);
  assert.equal(polled.state.time, paused.time);
  assert.ok(polled.requests > start.requests && polled.requests <= start.requests + 2);
  assert.ok(polled.bytes - start.bytes <= (polled.requests - start.requests) * 36_000);
  await escape(page);
  await sorterWait(page, () => window.__debug.minigame().state?.gold > 0);
  assert.equal((await sorterDebug(page)).state.phase, 'playing');
  const goldArrow = game.locator('.sorter-arrow[data-kind=gold]');
  await goldArrow.waitFor();
  assert.equal(await goldArrow.innerText(), zh ? '实时 GBP' : 'Live GBP');
  const liveTag = game.locator('.sorter-live-tag').filter({ hasText: zh ? '实时 · GBP' : 'Live · GBP' }).first();
  await liveTag.waitFor();
  const [edge, tag] = await Promise.all([goldArrow.boundingBox(), liveTag.boundingBox()]);
  assert.ok(edge.x + edge.width <= tag.x || tag.x + tag.width <= edge.x ||
    edge.y + edge.height <= tag.y || tag.y + tag.height <= edge.y, '金色边缘箭头遮住实时标签');
  const life = await liveTag.locator('.sorter-live-ring').evaluate(ring => ({
    degrees: parseFloat(ring.style.getPropertyValue('--remaining')), seconds: Number(ring.textContent),
  }));
  assert.ok(life.degrees > 0 && life.degrees <= 360 && life.seconds === Math.ceil(life.degrees / 60),
    '金信标签须显示六秒剩余时间和对应的倒计时环');
  await assertPrivacy();

  // 先跑完整进攻策略，记录自然发生的送信和翻车，再用构图夹具采样瞬间。
  const backfills = () => rpc.requests.filter(request => request.kind === 'backfill').length;
  const initialBackfills = backfills();
  await escape(page);
  await pauseCard.getByRole('button', { name: zh ? '重新开始' : 'Restart', exact: true }).click();
  await page.evaluate(() => window.__debug.sorterAutopilot(true));
  let natural;
  for (let i = 0; i < 18; i++) {
    natural = await step(600);
    if (natural.lastDelivery && natural.stats.crashes > 0 || natural.over) break;
  }
  assert.ok(natural.lastDelivery?.score > 0 && natural.lastDelivery.count > 0, '自动驾驶须在真实回放局中完成一单');
  assert.ok(natural.stats.crashes > 0, '自动驾驶局中须有车撞翻');
  if (natural.over) await page.keyboard.press('r');

  const threat = await jump('threat');
  const hunter = threat.cars.find(car => car.id === 2);
  const dx = hunter.x - threat.player.x, dz = hunter.z - threat.player.z;
  assert.equal(hunter.target, 0);
  assert.ok(Math.hypot(dx, dz) <= 12 && dx * Math.cos(threat.player.heading) + dz * Math.sin(threat.player.heading) > 0);
  const arrow = game.locator('.sorter-arrow[data-kind=threat]');
  assert.match(await arrow.innerText(), zh ? /截胡王在截你/ : /Interceptor is cutting you off/i);
  const threatEdge = await arrow.boundingBox();
  assert.ok(threatEdge && (threatEdge.x - stage.x < stage.width * .12 ||
    stage.x + stage.width - threatEdge.x - threatEdge.width < stage.width * .12 ||
    threatEdge.y - stage.y < stage.height * .12 ||
    stage.y + stage.height - threatEdge.y - threatEdge.height < stage.height * .12), '截路箭头应贴边');
  for (const panel of ['.sorter-hud', '.sorter-pause', '.sorter-ranking']) {
    const obstacle = await game.locator(panel).boundingBox();
    assert.ok(threatEdge.x + threatEdge.width <= obstacle.x || threatEdge.x >= obstacle.x + obstacle.width ||
      threatEdge.y + threatEdge.height <= obstacle.y || threatEdge.y >= obstacle.y + obstacle.height,
    '截路箭头应避开 ' + panel);
  }
  await shot('03-cutoff');

  const kill = await jump('kill');
  assert.ok(kill.scattered >= 20 && kill.player.kills > 0);
  const banner = game.locator('.sorter-banner[data-event=kill]');
  const heading = await banner.boundingBox();
  assert.ok(heading && !overlapsSorterTrain(heading, stage, kill.view.trainBounds), '击翻大字须避开车和长龙');
  assert.ok((heading.y + heading.height / 2 - stage.y) / stage.height >= .16 &&
    (heading.y + heading.height / 2 - stage.y) / stage.height <= .24);
  assert.match(await banner.innerText(), zh ? /击翻/ : /wiped out/i);
  const renderAtImpact = (await sorterDebug(page)).render.time;
  assert.ok(Number.isFinite(renderAtImpact), '实景必须报告最近绘制帧的时间');
  const clocks = await page.evaluate(() => Array.from({ length: 6 }, () => {
    window.__debug.sorterFrame(1000 / 60);
    const { state: { tick, visual }, render } = window.__debug.minigame();
    return { tick, time: visual.time, dt: visual.dt, slow: visual.slowLeft, rendered: render.time };
  }));
  const frozenFrames = clocks.filter(c => c.dt === 0 && c.time === kill.visual.time);
  assert.equal(frozenFrames.length, 4, '60Hz 下 70ms 顿帧应完整冻结连续四帧');
  assert.ok(clocks.slice(0, 4).every(c => c.rendered === renderAtImpact), '四帧间三维场景的绘制时间应保持不变');
  assert.ok(clocks.at(-1).rendered > renderAtImpact, '顿帧后实景应恢复绘制');
  assert.ok(frozenFrames.at(-1).tick > kill.tick, '顿帧期间规则仍按慢动作推进');
  assert.ok(clocks.at(-1).dt > 0 && clocks.at(-1).slow > 0);
  await page.evaluate(() => { for (let i = 0; i < 7; i++) window.__debug.sorterFrame(1000 / 60); });
  await shot('04-knockout');

  const crashed = await jump('crash');
  assert.ok(crashed.cars[0].crashed > 0 && crashed.scattered >= 20);
  const notice = game.locator('.sorter-crash');
  await notice.waitFor();
  assert.match(await notice.innerText(), zh ? /掉了.*封/ : /lost|dropped/i);
  assert.match(await notice.innerText(), /2/);
  await page.evaluate(() => { for (let i = 0; i < 12; i++) window.__debug.sorterFrame(1000 / 60); });
  await shot('05-respawn');

  // 小动态保留档位、翻车文字；视觉与规则时钟无需慢放。
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await jump('drift');
  assert.equal(await game.locator('.sorter-speed-lines').isVisible(), false);
  await game.locator('.sorter-drift[data-tier="3"]').waitFor();
  const reducedCrash = await jump('crash');
  assert.equal(reducedCrash.visual.slowLeft, 0);
  await notice.waitFor();
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  const motionToggle = pauseCard.getByRole('button', { name: zh ? '减少动态效果' : 'Reduce motion', exact: true });
  for (const enabled of [true, false]) {
    await escape(page);
    await motionToggle.click();
    assert.equal(await motionToggle.getAttribute('aria-pressed'), String(enabled));
    await escape(page);
    await jump('drift');
    assert.equal(await game.locator('.sorter-speed-lines').isVisible(), !enabled);
    await game.locator('.sorter-drift[data-tier="3"]').waitFor();
  }

  const delivery = await jump('delivery');
  assert.ok(delivery.player.delivering.hot);
  const counts = [delivery.player.delivering.count];
  for (let i = 0; i < 4; i++) {
    const state = await step(3);
    const order = state.player.delivering;
    assert.equal(Number((await game.locator('.sorter-order-count').innerText()).match(/\d+/)?.[0]), order.count);
    counts.push(order.count);
  }
  assert.ok(counts.every((count, i) => !i || count > counts[i - 1]), '吸入邮筒时计数器应逐次上涨');
  assert.ok(counts.at(-1) >= 40);
  assert.equal(await game.locator('.sorter-order[data-tier="3"] .sorter-order-multiplier').innerText(), '×3');
  await shot('06-hot-mailbox');
  const finalRush = await jump('sprint');
  assert.ok(finalRush.timeLeft > 0 && finalRush.timeLeft <= 20);
  assert.match(await game.innerText(), zh ? /收工冲刺/ : /closing rush/i);

  for (const retryKey of ['r', 'Space']) {
    const result = await jump('result');
    assert.equal(result.over, true);
    const card = game.locator('.sorter-card[data-phase=over]');
    await card.waitFor();
    assert.equal(await game.locator('.sorter-feedback').isVisible(), false);
    assert.ok((await card.locator('.sorter-final-place').innerText()).includes(String(result.report.place)));
    assert.equal((await card.locator('.sorter-stars').innerText()).split('★').length - 1, result.report.stars);
    const metric = (label) => card.locator('.sorter-stats div').filter({ has: page.getByText(label, { exact: true }) }).locator('dd').innerText();
    const { report } = result;
    for (const [key, expected] of [
      [zh ? '已存分' : 'Banked', report.score], [zh ? '击翻' : 'Knockouts', report.kills],
      [zh ? '翻车' : 'Wipeouts', report.crashes], [zh ? '最长长龙' : 'Longest tail', report.longest],
      [zh ? '最大一单' : 'Biggest delivery', report.biggest.count],
    ]) {
      assert.equal(parseInt((await metric(key)).replaceAll(',', ''), 10), expected, key);
    }
    assert.ok((await metric(zh ? '头号仇人' : 'Top rival')).trim());
    const gapText = (await card.locator('.sorter-gap').innerText()).trim();
    assert.ok(gapText);
    if (report.place === 1) assert.equal(gapText, zh ? '领先第 2 名 ' + report.nearMiss + ' 分'
      : 'Won by ' + report.nearMiss + (report.nearMiss === 1 ? ' point' : ' points'));
    assert.ok((await card.locator('.sorter-recap').innerText()).trim());
    assert.match(await card.locator('.sorter-data').innerText(), zh ? /真实.*封/s : /real.*letters/is);
    await assertPrivacy();
    if (retryKey === 'r') await shot('07-results');
    const beforeReplay = await sorterDebug(page);
    await page.keyboard.press(retryKey);
    await sorterWait(page, () => window.__debug.minigame().state?.phase === 'playing');
    const retry = await sorterDebug(page);
    assert.equal(retry.state.score, 0);
    assert.equal(retry.state.ranking.length, 8);
    assert.ok(retry.state.timeLeft > 178);
    assert.equal(retry.requests, beforeReplay.requests);
    assert.equal(retry.bytes, beforeReplay.bytes);
    assert.equal(backfills(), initialBackfills);
  }
  assert.equal(await page.evaluate(() => window.__debug.venue('arcade').screenFrame), frame);
  await escape(page);
  await pauseCard.getByRole('button', { name: zh ? '回到游戏厅' : 'Back to the arcade', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.deepEqual(await sorterDebug(page), { open: false, id: null });
  assert.deepEqual(await page.evaluate(() => Object.keys(window.__debug).filter(k => k.startsWith('sorter'))), []);
  assert.equal((await place(page)).current, 'arcade');
  await sorterWait(page, paused => window.__debug.venue('arcade').screenFrame > paused, frame);
  const stopped = rpc.requests.filter(entry => entry.kind !== 'map').length;
  await page.clock.fastForward(24_300);
  assert.equal(rpc.requests.filter(entry => entry.kind !== 'map').length, stopped, '退出后邮局查询应停止');
  log(name + ' 离线验收', { render: start.render, backfill: { requests: start.requests, bytes: start.bytes },
    delivery: natural.lastDelivery, crashes: natural.stats.crashes, frozenFrames: frozenFrames.length,
    observedHoldMs: frozenFrames.length * 1000 / 60, hitstopMs: kill.visual.hitstopLeft * 1000, vacuumCounts: counts });
}

async function checkSorterCache(page, rpc) {
  await blockArcadeGamePopups(page);
  await page.clock.install({ time: new Date('2026-12-07T10:15:10Z') });
  await open(page, '?place=map&focus=post&lang=zh');
  await settled(page, 'map');
  await sorterWait(page, () => window.__debug.feed()?.head >= 40_000);
  await page.locator('.city-panel .city-primary').click();
  await settled(page, 'post');
  await postReadyForSorter(page);
  await page.locator('[data-venue=post] > button').click();
  await settled(page, 'map');
  await page.clock.fastForward(31_000);
  rpc.advance({ blocks: 41 });
  await sorterWait(page, () => window.__debug.feed()?.head >= 40_041);
  await page.locator('.city-pin[data-place=arcade]').click();
  await page.locator('.city-panel .city-primary').click();
  await settled(page, 'arcade');
  const before = rpc.requests.length;
  await page.mouse.click(...await arcadePoint(page, 'sorter'));
  await sorterWait(page, () => window.__debug.minigame().requests > 0);
  const first = await sorterDebug(page);
  assert.equal(first.requests, 1);
  assert.deepEqual(rpc.requests.slice(before).filter(entry => entry.kind !== 'map'), [{ kind: 'live', size: 30 }]);
  assert.ok(first.bytes <= 36_000);
  assert.equal(first.state.phase, 'playing');
  assert.equal(first.state.ranking.length, 8);
  assert.equal(await page.evaluate(() => typeof window.__debug.sorterJump), 'undefined',
    '没有 capture 参数时不能摆拍赛况');
  assert.ok(first.state.tick < 120, '缓存命中后应在开局两秒内追链');
  const dialog = page.locator('dialog.minigame');
  await dialog.getByRole('button', { name: '暂停', exact: true }).click();
  assert.equal((await sorterDebug(page)).state.phase, 'paused');
  assert.equal(await dialog.locator('.sorter-feedback').isVisible(), false);
  await escape(page);
  assert.equal((await sorterDebug(page)).state.phase, 'playing');
  await escape(page);
  await dialog.locator('.sorter-card').getByRole('button', { name: '回到游戏厅', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.deepEqual(await sorterDebug(page), { open: false, id: null });
  assert.equal((await place(page)).current, 'arcade');
  const stopped = rpc.requests.filter(entry => entry.kind !== 'map').length;
  await page.clock.fastForward(24_300);
  assert.equal(rpc.requests.filter(entry => entry.kind !== 'map').length, stopped, '局中退出应取消下一轮查询');
  log('分拣邮差缓存命中首轮追链', { requests: first.requests, bytes: first.bytes });
}

async function checkSorterCompact(page) {
  await blockArcadeGamePopups(page);
  await page.clock.install({ time: new Date('2026-12-07T10:15:10Z') });
  await open(page, '?place=arcade&lang=zh&capture&seed=1');
  await settled(page, 'arcade');
  const shell = page.locator('[data-venue=arcade]');
  await shell.locator('.venue-feed-row').filter({ hasText: '极速邮差' }).click();
  await shell.locator('.venue-detail').getByRole('button', { name: '开始玩 →', exact: true }).click();
  await sorterWait(page, () => window.__debug.minigame().state?.tick > 0);
  const game = page.locator('dialog.minigame .sorter');
  await game.locator('.sorter-hud').waitFor();
  const visible = p => p.left > 0 && p.left < 100 && p.top > 0 && p.top < 100;
  const { view } = (await sorterDebug(page)).state;
  assert.ok(visible(view.player), '开局车须在镜头内');
  assert.ok(view.letters.some(p => visible(p) && Math.hypot(p.left - view.player.left, p.top - view.player.top) <= 26),
    '开局须能看到玩家附近的信件');
  assert.ok(view.mailboxes.filter(visible).length >= 2, '开局须能看到至少两个邮筒');

  const canvas = await game.locator('canvas').first().boundingBox();
  const hud = await game.locator('.sorter-hud').boundingBox();
  const board = await game.locator('.sorter-ranking').boundingBox();
  assert.ok(!overlapsSorterTrain(hud, canvas, view.trainBounds), '开局 HUD 应避开玩家与长龙');
  assert.ok(!overlapsSorterTrain(board, canvas, view.trainBounds), '开局排名榜应能看清');
  await page.screenshot({ path: (interactionShots ?? root + 'output') + '/arcade-sorter/zh-compact-1280.png', animations: 'disabled' });
  const trail = await page.evaluate(() => {
    window.__debug.sorterLoadTest();
    window.__debug.sorterStep(1);
    return window.__debug.minigame().state;
  });
  assert.equal(trail.view.tail.length, 40);
  const loadedHud = await game.locator('.sorter-hud').boundingBox();
  assert.ok(!overlapsSorterTrain(loadedHud, canvas, trail.view.trainBounds));
  assert.deepEqual(await game.locator('.sorter-ranking').boundingBox(), board);
  // 前半秒真实街面不断用新信替换旧信。观察正在淡出的实例，覆盖实际 WebGL 绘制路径。
  const fade = await page.evaluate(() => Array.from({ length: 30 }, () => {
    window.__debug.sorterStep(1);
    const { state, render } = window.__debug.minigame();
    return { count: state.letters, fading: render.fading };
  }));
  assert.ok(fade.every(frame => frame.count === 60));
  assert.ok(fade.at(-1).fading >= 4 && fade.every(frame => frame.fading <= 6), '地面信应逐封交叠淡出');
  await escape(page);
  await game.getByRole('button', { name: '回到游戏厅', exact: true }).click();
}

async function checkSorterFrameRate(page) {
  await blockArcadeGamePopups(page);
  await open(page, '?place=arcade&lang=zh&capture&seed=1');
  await settled(page, 'arcade');
  const shell = page.locator('[data-venue=arcade]');
  await shell.locator('.venue-feed-row').filter({ hasText: '极速邮差' }).click();
  await shell.locator('.venue-detail').getByRole('button', { name: '开始玩 →', exact: true }).click();
  await sorterWait(page, () => window.__debug.minigame().state?.tick > 0);
  const observation = await page.evaluate(async () => {
    window.__debug.sorterLoadTest();
    const load = window.__debug.minigame().state;
    const gaps = [], peak = { calls: 0, triangles: 0 };
    let last, frames = 0, driving = false, loadedTick = load.tick;
    // 每个样本两端都要满载。车辆抢走信或撞断长龙时补一次夹具，补货帧不采样。
    await new Promise(resolve => {
      function measure(now) {
        const { state, render } = window.__debug.minigame();
        if (state.letters === 60 && state.cars.length === 8 && state.cars.every(c => !c.crashed && c.tail === 40)) {
          if (last !== undefined) gaps.push(now - last);
          last = now;
          driving ||= state.tick > loadedTick;
          peak.calls = Math.max(peak.calls, render.calls);
          peak.triangles = Math.max(peak.triangles, render.triangles);
        } else {
          window.__debug.sorterLoadTest();
          loadedTick = window.__debug.minigame().state.tick;
          last = undefined;
        }
        if (gaps.length < 120 && ++frames < 600) requestAnimationFrame(measure);
        else resolve();
      }
      requestAnimationFrame(measure);
    });
    gaps.sort((a, b) => a - b);
    const mid = (gaps.length - 1) / 2;
    return { frames: gaps.length,
      medianMs: gaps.length ? (gaps[Math.floor(mid)] + gaps[Math.ceil(mid)]) / 2 : null,
      p95Ms: gaps.length ? gaps[Math.ceil(gaps.length * .95) - 1] : null, driving, render: peak,
      load: { tails: load.cars.map(c => c.tail), letters: load.letters, cars: load.ranking.length } };
  });
  log('极速邮差高档帧率观测', observation);
  assert.equal((await place(page)).render.quality, 'high');
  assert.deepEqual(page.viewportSize(), { width: 1440, height: 900 });
  assert.deepEqual(observation.load, { tails: Array(8).fill(40), letters: 60, cars: 8 });
  assert.equal(observation.frames, 120, '须采足 120 个满载帧间隔');
  assert.equal(observation.driving, true, '满载时游戏须保持运行');
  assert.ok(observation.render.calls > 0 && observation.render.calls <= 200);
  assert.ok(observation.render.triangles > 0 && observation.render.triangles <= 200_000);
  assert.ok(observation.medianMs <= 16.7 + 1e-9, '高档帧时间中位数超过 16.7 ms');
  await escape(page);
  await page.locator('.sorter-card').getByRole('button', { name: '回到游戏厅', exact: true }).click();
}

async function checkSorterMountFailure(page) {
  await blockArcadeGamePopups(page);
  await page.route(/\/assets\/sorter-[^/]+\.js$/, route => route.fulfill({
    contentType: 'text/javascript',
    body: `export async function mount(_container, { signal }) {
      signal.addEventListener('abort', () => { window.sorterMountAborted = true; });
      throw new Error('测试挂载失败');
    }`,
  }));
  for (const [lang, message] of [
    ['zh', '小游戏加载失败，请重试。'],
    ['en', 'The game could not load. Please try again.'],
  ]) {
    await open(page, '?place=arcade&lang=' + lang);
    await settled(page, 'arcade');
    const frame = await page.evaluate(() => window.__debug.venue('arcade').screenFrame);
    const unexpectedDialogs = [];
    const dismiss = async dialog => {
      unexpectedDialogs.push(dialog.message());
      await dialog.dismiss();
    };
    page.on('dialog', dismiss);
    await page.mouse.click(...await arcadePoint(page, 'sorter'));
    const toast = page.locator('[data-venue=arcade] .venue-status-toast');
    await toast.getByText(message, { exact: true }).waitFor({ timeout: 5500 });
    await toast.waitFor({ state: 'hidden', timeout: 6500 });
    page.off('dialog', dismiss);
    assert.deepEqual(unexpectedDialogs, []);
    assert.deepEqual(await sorterDebug(page), { open: false, id: null });
    assert.equal(await page.locator('.minigame').count(), 0);
    assert.equal(await page.evaluate(() => window.sorterMountAborted), true);
    assert.deepEqual(await page.evaluate(() => Object.keys(window.__debug).filter(key => key.startsWith('sorter'))), []);
    await sorterWait(page, before => window.__debug.venue('arcade').screenFrame > before, frame);
  }
}

async function postReadyForSorter(page) {
  await sorterWait(page, () => window.__debug.venue('post')?.backfill?.status === 'ready');
}

async function verifyRound2Map(page) {
  await open(page, '?place=map&focus=post&lang=zh');
  await settled(page, 'map');
  await page.locator('.city-panel h2').getByText('邮局').waitFor();
  await page.locator('.city-flying').waitFor({ state: 'hidden' });
  const overlaps = () => page.evaluate(() => {
    const regions = [...document.querySelectorAll('.city-panel, .city-brand, .city-tour, .city-pulse')]
      .filter(element => element.getClientRects().length > 0).map(element => element.getBoundingClientRect());
    return [...document.querySelectorAll('.city-labels button:not([hidden])')].filter(element => {
      const rect = element.getBoundingClientRect();
      return regions.some(region => rect.left < region.right && rect.right > region.left &&
        rect.top < region.bottom && rect.bottom > region.top);
    }).map(element => element.textContent);
  });
  assert.deepEqual(await overlaps(), []);
  await page.locator('.city-tour').click();
  await page.locator('.city-panel').getByRole('heading', { name: '中央体育场', exact: true }).waitFor();
  await page.locator('.city-flying').waitFor({ state: 'hidden' });
  assert.deepEqual(await overlaps(), []);
  // 把介绍卡移到一个可见标注的锚点，再恢复，验证两个方向的可见性。
  const label = page.locator('.city-labels button:visible').first();
  const text = await label.textContent();
  const pin = page.locator('.city-labels button').filter({ hasText: text }).first();
  const bounds = await label.boundingBox();
  const card = page.locator('.city-panel');
  await card.evaluate((element, { x, y }) => {
    Object.assign(element.style, { left: x + 'px', top: y + 'px', right: 'auto', animation: 'none' });
  }, bounds);
  // 标注被介绍卡盖住锚点时，要么挪到附近空位、要么隐藏，但不能和介绍卡重叠。
  await page.waitForFunction(name => {
    const pin = [...document.querySelectorAll('.city-labels button')].find(element => element.textContent === name);
    const box = document.querySelector('.city-panel').getBoundingClientRect(), rect = pin.getBoundingClientRect();
    return pin.hidden || !(rect.left < box.right && rect.right > box.left && rect.top < box.bottom && rect.bottom > box.top);
  }, text, { timeout: 1500 });
  await card.evaluate(element => element.removeAttribute('style'));
  await pin.waitFor({ state: 'visible', timeout: 1500 });
  await round2BShot(page, 'map-tour-stadium-zh');
}

function dockMock() {
  const [log] = JSON.parse(readFileSync(new URL('./fixtures/dock/logs.json', import.meta.url)))
    .filter(entry => entry.topics[0] === MINT_V3);
  const block = Number(log.blockNumber), batches = [];
  return {
    time: Number(log.blockTimestamp) * 1000 + 1000,
    pool: log.address,
    batches,
    respond(method, [arg] = []) {
      if (method === 'eth_blockNumber') return log.blockNumber;
      if (method === 'eth_getBlockByNumber') return { timestamp: log.blockTimestamp };
      if (method === 'eth_getLogs' && arg.topics?.[0]?.includes(MINT_V3)) {
        return Number(arg.fromBlock) <= block && Number(arg.toBlock) >= block ? [log] : [];
      }
      if (method !== 'eth_call') return;
      if (arg.to === MULTICALL3) batches.push(multicallItems(arg.data));
      if (arg.to === log.address) {
        const token = arg.data === '0x0dfe1681' ? USDC : CIRBTC;
        return '0x' + token.slice(2).padStart(64, '0');
      }
    },
  };
}

function exchangeMock() {
  const start = Date.UTC(2026, 11, 8, 13, 16), word = value => BigInt(value).toString(16).padStart(64, '0');
  let head = 921_000;
  const pairs = [EXCHANGE_TOKEN, ...Object.entries(TOKENS).filter(([, token]) => ['WETH', 'EURC', 'USYC'].includes(token.symbol)).map(([id]) => id),
    ...Array.from({ length: 8 }, (_, i) => whaleAddress(0xa845n << 144n | BigInt(i + 1)))];
  const pools = pairs.map((_, i) => i === 0 ? EXCHANGE_POOL : '0x' + word(0xd7a000 + i));
  const logs = pairs.flatMap((token, i) => {
    const market = pools[i], base = TOKENS[token]?.decimals ?? 8;
    return [
      listingLog(head - 38 + i % 3, i * 5, start, ZERO, token, market),
      ...Array.from({ length: 4 }, (_, j) => swapLog(head - (i < 2 ? 5 : 35) + j, i * 5 + 1 + j, start, {
        ...(i === 0 && j === 3 ? { sender: '0x5064f75c4507ce3cc93fffe5b30c2362d56e163b' } : {}),
        pool: market, amount0: -BigInt((12 - i) * 310 + j * 245) * 10n ** 18n,
        sqrt: BigInt(Math.floor(2 ** 96 * Math.sqrt(10 ** (base - 18) / ((12 - i) * 3.43 * (1 + j * (i % 2 ? -.007 : .004)))))),
      })),
    ];
  });
  const requests = [], listed = listingLog(head + 1, 2, start + 15_000, ZERO, whaleAddress(0x9426));
  return {
    start, requests, listed,
    publish() {
      head++;
      logs.push(listed, ...Array.from({ length: 5 }, (_, i) => swapLog(head, i + 3, start + 15_000, {
        amount0: -BigInt(15_300 + 210 * i) * 10n ** 18n,
        sqrt: BigInt(Math.floor(2 ** 96 * Math.sqrt(1e-10 / (42.67 + .32 * i)))),
      })));
      return head;
    },
    respond(method, params) {
      if (method === 'eth_blockNumber') return exchangeHex(head);
      if (method === 'eth_getBlockByNumber') return { timestamp: exchangeHex(start / 1000 + Number(params[0]) - 921_000) };
      const [arg] = params ?? [];
      if (method === 'eth_getTransactionReceipt' && arg === listed.transactionHash) {
        return { transactionHash: arg, logs: [listed], gasUsed: '0x5208', effectiveGasPrice: '0x1', status: '0x1' };
      }
      if (method === 'eth_call' && ['0x18160ddd', '0x313ce567'].includes(arg.data)) {
        requests.push({ method, arg });
        return '0x' + word(arg.data === '0x313ce567' ? 8 : TOKENS[arg.to]?.symbol === 'USYC' ? 0 : 152_250_000);
      }
      if (method !== 'eth_getLogs') return;
      if (arg.topics?.flat().some(topic => [SWAP_V4, SWAP_V3, INITIALIZE_V4].includes(topic))) requests.push({ method, arg });
      return logs.filter(log => Number(log.blockNumber) >= Number(arg.fromBlock) && Number(log.blockNumber) <= Number(arg.toBlock)
        && (!arg.address || [arg.address].flat().includes(log.address))
        && (arg.topics ?? []).every((entry, i) => entry == null || [entry].flat().includes(log.topics[i])));
    },
  };
}

async function verifyVenuePicking(page, cases, useFixture) {
  const tip = page.locator('.venue-pick-tip');
  const screenshotDir = process.env.CITY_PICK_SHOTS;
  if (screenshotDir) mkdirSync(screenshotDir, { recursive: true });
  await page.clock.install({ time: cases[0].fixture.start });
  for (const { id, fixture, points, heading, field } of cases) {
    useFixture(fixture);
    fixture.continueHistory?.();
    await page.clock.setSystemTime(fixture.start + 1000);
    await open(page, '?place=' + id + '&lang=zh');
    await settled(page, id);
    const pointKey = { council: 'pickPoints', workshop: 'machinePoint' }[id] ?? 'pickPoint';
    await page.waitForFunction(([id, key]) => window.__debug.venue(id)?.[key]?.length, [id, pointKey]);
    const candidates = points(await marketDebug(page, id)).filter(Boolean);
    const canvasPoints = await page.evaluate(candidates => candidates.filter(([x, y]) =>
      document.elementFromPoint(x, y)?.id === 'gl'), candidates);
    assert.ok(canvasPoints.length, id + ' 应有未被面板遮挡的可点物件');
    const [x, y] = canvasPoints[0];
    const targetIndex = candidates.findIndex(([px, py]) => px === x && py === y);
    const detail = page.locator('[data-venue=' + id + '] .venue-drawer .venue-detail');
    if (id === 'lending') {
      // 第三柜台前排队人物的躯干在默认机位下挡住柜台。
      const queuePoint = [848, 697];
      assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, queuePoint), 'gl');
      await page.mouse.move(...queuePoint);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.notEqual(await page.locator('#gl').evaluate(canvas => getComputedStyle(canvas).cursor), 'pointer');
      assert.equal(await tip.isVisible(), false);
      await page.mouse.click(...queuePoint);
      assert.equal(await detail.count(), 0);
      if (screenshotDir) await page.screenshot({ path: screenshotDir + '/lending-hover.png' });
    }
    await page.mouse.move(x, y);
    await tip.filter({ hasText: /^点击查看详情$/ }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('#gl').evaluate(canvas => getComputedStyle(canvas).cursor), 'pointer');
    if (screenshotDir && id === 'lending') await page.screenshot({ path: screenshotDir + '/hover.png' });
    await page.mouse.down();
    await page.mouse.move(x + 20, y, { steps: 4 });
    if (id === 'lending') await page.waitForFunction(x => Math.abs(window.__debug.venue('lending').pickPoint[0] - x) > 5, x);
    await page.mouse.up();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    assert.equal(await detail.count(), 0, id + ' 拖动后不得打开详情');
    const [clickX, clickY] = points(await marketDebug(page, id))[targetIndex];
    await page.mouse.click(clickX, clickY);
    await (field ? detail.getByText(field, { exact: true }) : detail.getByRole('heading', { name: heading }).first()).waitFor();
    if (screenshotDir && id === 'lending') {
      await page.mouse.move(10, 10);
      await tip.waitFor({ state: 'hidden' });
      await page.screenshot({ path: screenshotDir + '/click.png' });
    }
    const blockLink = id === 'council' ? await detail.locator('a[href*="/block/"]').getAttribute('href') : undefined;
    await detail.locator('.venue-detail-close').click();
    await detail.waitFor({ state: 'hidden' });
    if (blockLink) {
      const { representativePoints } = await marketDebug(page, id);
      const [headX, headY] = representativePoints[targetIndex];
      await page.mouse.click(headX, headY);
      await detail.locator('a[href="' + blockLink + '"]').waitFor();
      await detail.locator('.venue-detail-close').click();
    }
  }
}

async function checkExchange(page, chunks, rpc) {
  const dir = process.env.CITY_EXCHANGE_SHOTS ?? root + 'output/venue-exchange';
  mkdirSync(dir, { recursive: true });
  await page.clock.install({ time: rpc.start + 1000 });
  await open(page, '?place=map&lang=zh&season-date=2026-12-15T12:00:00');
  await settled(page, 'map');
  assert.equal(await page.locator('.city-pin[data-place]').count(), LAYOUT.length + 1);
  await page.locator('.xmas-tree-label').waitFor({ state: 'visible' });
  await page.locator('.xmas-star-label').waitFor({ state: 'visible' });
  assert.ok(![...chunks].some(path => /\/assets\/exchange-.*\.js$/.test(path)), '地图不预载大厅');
  await page.getByRole('button', { name: '金融区', exact: true }).click();
  await page.locator('.city-flying').waitFor({ state: 'hidden' });
  const districts = page.locator('.city-district:visible');
  await districts.and(page.getByRole('button', { name: '金融区', exact: true })).waitFor();
  assert.equal(await districts.count(), 1);
  const pin = page.locator('.city-pin[data-place=exchange]');
  await pin.waitFor();
  const labelBoxes = await page.locator('.city-pin:visible').evaluateAll(labels =>
    labels.filter(label => ['gold', 'exchange', 'mint', 'fx', 'vault'].includes(label.dataset.place)).map(label => {
      const { left, top, right, bottom } = label.getBoundingClientRect();
      return { id: label.dataset.place, left, top, right, bottom };
    }));
  assert.equal(labelBoxes.length, 5, '金融区五个场所名牌可见');
  const exchangeBox = labelBoxes.find(box => box.id === 'exchange');
  for (const box of labelBoxes.filter(box => box !== exchangeBox)) {
    assert.ok(box.right <= exchangeBox.left || box.left >= exchangeBox.right ||
      box.bottom <= exchangeBox.top || box.top >= exchangeBox.bottom, '交易所名牌与 ' + box.id + ' 重叠');
  }
  await page.screenshot({ path: dir + '/exchange-map.png' });
  await pin.click();
  await page.locator('.city-panel h2').filter({ hasText: '交易所' }).waitFor();
  await page.waitForFunction(() => window.__debug.marketMap().samples.exchange?.count > 0);
  assert.equal(await page.locator('.city-panel .city-metric').count(), 0);
  await page.screenshot({ path: dir + '/exchange-map-entry.png' });
  const [batchRequest] = await Promise.all([
    page.waitForRequest(request => {
      if (!rpcOrigins.has(new URL(request.url()).origin) || request.method() !== 'POST') return false;
      const { method, params } = request.postDataJSON();
      return method === 'eth_call' && params[0]?.to?.toLowerCase() === MULTICALL3;
    }),
    mintEntry(page),
  ]);
  assert.equal(multicallItems(batchRequest.postDataJSON().params[0].data).length, 8);
  assert.ok(MAINNET_RPC_URLS.slice(1).includes(new URL(batchRequest.url()).origin), '交易所批量识别使用备用节点');
  await settled(page, 'exchange');
  assert.equal(new URL(page.url()).searchParams.get('place'), 'exchange');
  await page.waitForFunction(() => {
    const info = window.__debug.venue('exchange');
    return info?.backfill?.status === 'ready' && info.filledCells === 12 && Object.keys(info.assets).length === 4;
  });
  const replay = await marketDebug(page, 'exchange');
  assert.ok(replay.backfill.requests <= 6 && replay.backfill.bytes <= 150_000);
  assert.equal(replay.score.count, 48);
  assert.equal(replay.listingRows, 6);
  assert.equal(replay.bellRings, 0);
  assert.equal(replay.traderLifts, 0);
  assert.equal(replay.largeTradeActive, false);
  assert.equal(replay.tickerLength, 8);
  assert.equal(replay.ambient.actors, 32);
  budget(replay.render, 'high', 220, 200_000, '交易所回填高档');
  const venue = page.locator('[data-venue=exchange]');
  await checkDrawerFraming(page, 'exchange');
  await page.screenshot({ path: dir + '/exchange-drawer.png' });
  assert.equal(await venue.locator('.venue-scoreboard dt').filter({ hasText: '自动交易占比' })
    .locator('+ dd').textContent(), '2.1%');
  await venue.getByRole('button', { name: '渠道', exact: true }).click();
  await venue.getByText('入口类型来自人工核实的地址表，表外入口归为其他', { exact: false }).waitFor();
  const channelRows = venue.getByRole('table').locator('tbody tr');
  assert.equal(await channelRows.count(), 4);
  assert.match(await channelRows.first().innerText(), /其他入口\s+47\s+/);
  assert.match(await channelRows.nth(1).innerText(), /自动交易账户\s+1\s+4,455 USDC\s+2.1%/);
  await page.screenshot({ path: dir + '/channels.png', animations: 'disabled' });
  await venue.getByRole('button', { name: '流水记录', exact: true }).click();
  const botTrade = venue.locator('.venue-feed-row').filter({ has: page.getByText('自动', { exact: true }) });
  assert.equal(await botTrade.count(), 1);
  await botTrade.click();
  const entry = venue.locator('.venue-detail dt').filter({ hasText: /^入口$/ }).locator('+ dd');
  assert.match(await entry.innerText(), /自动交易账户.*同一个地址发起/s);
  assert.equal(new URL(await venue.locator('.venue-detail a[href*="addr=0x5064"]').getAttribute('href'), page.url())
    .searchParams.get('addr'), '0x5064f75c4507ce3cc93fffe5b30c2362d56e163b');
  await venue.locator('.venue-detail-close').click();
  await venue.getByRole('button', { name: '行情', exact: true }).click();
  await venue.getByRole('button', { name: '按涨跌幅' }).click();
  assert.equal(await venue.getByRole('button', { name: '按涨跌幅' }).getAttribute('aria-pressed'), 'true');
  assert.equal(await venue.locator('button.exchange-quote').count(), 12);
  await venue.locator('button.exchange-quote').first().click();
  await visible(page, '[data-venue=exchange] .venue-detail');
  assert.match(await venue.locator('.venue-detail').innerText(), /不构成任何投资建议/);
  await venue.locator('.venue-detail-close').click();
  await venue.locator('.venue-drawer > .venue-hud-toggle').click();
  await venue.locator('.venue-scoreboard > .venue-hud-toggle').click();
  await venue.locator('.venue-ticker > .venue-hud-toggle').click();
  await page.screenshot({ path: dir + '/exchange-interior.png' });

  const head = rpc.publish();
  await page.waitForFunction(head => window.__debug.venue('exchange')?.liveQuery.cursor === head, head);
  const live = await marketDebug(page, 'exchange');
  assert.equal(live.score.count, 53);
  assert.equal(live.newListings, 13);
  assert.equal(live.bellRings, 1);
  assert.equal(live.bellState, 'ringing');
  assert.equal(live.traderLifts, 1);
  assert.equal(live.largeTradeActive, true);
  assert.equal(live.largeTradeQueue, 3);
  budget(live.render, 'high', 220, 200_000, '交易所实时高档');
  await page.screenshot({ path: dir + '/exchange-large.png' });
  await venue.locator('.venue-drawer > .venue-hud-toggle').click();
  await venue.getByRole('button', { name: '新上市', exact: true }).click();
  await venue.locator('.exchange-listing button').first().click();
  await venue.getByText('整笔交易', { exact: true }).click();
  await venue.locator('.tx-anatomy li').filter({ hasText: '新交易池上线' }).waitFor();
  await venue.locator('.venue-detail-close').click();

  assert.equal(rpc.requests.filter(({ arg }) => arg.data === '0x18160ddd').length, 4);
  await page.clock.setSystemTime(rpc.start + 3600_000);
  await visible(page, '#report[data-venue-report] img');
  assert.equal(await page.locator('#reportDownload').isVisible(), false);
  const filters = rpc.requests.filter(({ method, arg }) => method === 'eth_getLogs' && arg.topics.flat().includes(INITIALIZE_V4));
  assert.ok(filters.every(({ arg }) => [arg.address].flat().includes(EXCHANGE_FILTERS[0].address)));
  await escape(page);
  await page.locator('#report').waitFor({ state: 'hidden' });
  await venue.getByRole('button', { name: /返回城市/ }).click();
  await settled(page, 'map');
  assert.equal((await marketDebug(page, 'exchange')).liveQuery.running, false);
  log('交易所离线回填与实时', { backfill: replay.backfill, trades: live.score.count, listings: live.newListings, render: live.render });
}

function galleryMock() {
  const start = Date.UTC(2026, 11, 9, 1, 20);
  let head = 921_000;
  const logs = [12, 11, 10, 9, 8, 7].flatMap((size, series) => Array.from({ length: size }, (_, i) =>
    galleryLog(head - size + i + 1, series, start - (size - i - 1) * 1000, gallerySeries(series + 1), BigInt(i + 1))));
  logs.push({ ...galleryLog(head, 7, start), topics: logs[0].topics.slice(0, 3) });
  logs.push(galleryLog(head, 8, start, '0x6049c9a0e26405c0985f9e3685c87d0ae917f82b'));
  logs.push(galleryLog(head - 2900, 0, start - 25 * 60_000, gallerySeries(1)));
  logs.push(galleryLog(head - 2901, 0, start - 25 * 60_000, gallerySeries(30)));
  const queries = [];
  return {
    start, queries,
    publish(count = 1) {
      head++;
      logs.push(...Array.from({ length: count }, (_, i) => galleryLog(head, i, start + 15_000, gallerySeries(1), BigInt(999 + i))));
      return head;
    },
    respond(method, [arg] = []) {
      if (method === 'eth_blockNumber') return exchangeHex(head);
      if (method === 'eth_getBlockByNumber') return { timestamp: exchangeHex(start / 1000 + Number(arg) - 921_000) };
      if (method === 'eth_getLogs' && arg.topics?.[0] === TRANSFER_TOPIC && arg.topics[1] === galleryWord(0)) {
        queries.push(arg);
        return logs.filter(log => (!arg.address || arg.address.includes(log.address)) &&
          Number(log.blockNumber) >= Number(arg.fromBlock) && Number(log.blockNumber) <= Number(arg.toBlock));
      }
    },
  };
}

async function checkGallery(page, chunks, rpc) {
  const dir = process.env.CITY_GALLERY_SHOTS ?? root + 'output/venue-gallery';
  mkdirSync(dir, { recursive: true });
  const shot = name => page.screenshot({ path: dir + '/gallery-' + name + '.png' });
  await page.clock.install({ time: rpc.start + 1000 });
  await open(page, '?place=map&lang=zh');
  await settled(page, 'map');
  assert.ok(![...chunks].some(path => /\/assets\/gallery-.*\.js$/.test(path)));
  await page.getByRole('button', { name: '市集区', exact: true }).click();
  await page.locator('.city-flying').waitFor({ state: 'hidden' });
  const pin = page.locator('.city-pin[data-place=gallery]');
  await pin.waitFor();
  const boxes = await page.locator('.city-labels button:visible').evaluateAll(labels => labels.map(label => {
    const { left, top, right, bottom } = label.getBoundingClientRect();
    return { id: label.dataset.place, left, top, right, bottom };
  }));
  const gallery = boxes.find(({ id }) => id === 'gallery');
  assert.ok(gallery);
  for (const other of boxes.filter(box => box !== gallery)) {
    assert.ok(other.left >= gallery.right || other.right <= gallery.left || other.top >= gallery.bottom ||
      other.bottom <= gallery.top, '画廊名牌与 ' + other.id + ' 重叠');
  }
  await shot('map');
  await pin.click();
  await page.locator('.city-panel h2').getByText('链上画廊').waitFor();
  await page.waitForFunction(() => window.__debug.marketMap().samples.gallery?.count > 0);
  assert.equal(await page.locator('.city-panel .city-metric').count(), 0);
  await shot('map-entry');
  await mintEntry(page);
  await settled(page, 'gallery');
  assert.equal(new URL(page.url()).searchParams.get('place'), 'gallery');
  await page.waitForFunction(() => ['ready', 'error'].includes(window.__debug.venue('gallery')?.backfill?.status));
  const replay = await marketDebug(page, 'gallery');
  assert.equal(replay.backfill.status, 'ready');
  const { discovery, targeted } = replay.backfill.stages;
  assert.equal(discovery.events, 57);
  assert.equal(targeted.events, 1);
  assert.ok(discovery.bytes <= 120_000 && discovery.requests <= 6);
  assert.ok(targeted.bytes <= 80_000 && targeted.requests <= 4);
  assert.equal(replay.emptyFrames, 0);
  assert.deepEqual(replay.rooms, [8, 8, 8, 8, 8]);
  assert.equal(replay.hung, 0);
  assert.equal(replay.phase, 'idle');
  assert.ok(replay.textures <= 48);
  budget(replay.render, 'high', 220, 200_000, '画廊回填高档');
  const venue = page.locator('[data-venue=gallery]');
  await checkDrawerFraming(page, 'gallery');
  await venue.getByText('画作由本页根据藏品编号生成，不是藏品本身的图片。').first().waitFor();
  await shot('interior');
  const detail = venue.locator('.venue-detail');
  // 固定机位下，中央展厅的第一幅画位于此处；直接点击画布验证拾取。
  await page.mouse.click(504, 412);
  await detail.getByText('0x0303…0303', { exact: true }).waitFor();
  await detail.locator('.venue-detail-close').click();
  await venue.getByRole('button', { name: '展厅', exact: true }).click();
  const art = venue.locator('.gallery-work').first();
  await art.click();
  await detail.waitFor();
  await detail.getByText('编号（tokenId）').waitFor();
  await detail.getByText('接收地址').waitFor();
  assert.match(await detail.innerText(), /0x0101…0101/);
  const firstTx = galleryLog(921_000, 0, rpc.start).transactionHash;
  assert.equal(await detail.locator('a[href="' + NETS.mainnet.tx + firstTx + '"]').count(), 1);
  await shot('detail');
  await venue.locator('.venue-detail-close').click();
  await venue.locator('.venue-drawer > .venue-hud-toggle').click();

  const accepted = rpc.publish(9);
  await page.waitForFunction(head => window.__debug.venue('gallery')?.liveQuery.cursor === head, accepted);
  assert.equal((await marketDebug(page, 'gallery')).score.count, 66);
  await page.waitForFunction(() => window.__debug.venue('gallery').phase === 'walk');
  const carried = await marketDebug(page, 'gallery');
  assert.equal(carried.queued, 6);
  assert.equal(carried.hung, 0);
  await page.waitForTimeout(620);
  await shot('hanging');
  await page.waitForFunction(() => window.__debug.venue('gallery').phase === 'hang');
  await page.waitForFunction(() => window.__debug.venue('gallery').phase === 'lit');
  const installed = await marketDebug(page, 'gallery');
  assert.equal(installed.hung, 1);
  assert.ok(installed.textures <= 48);
  budget(installed.render, 'high', 220, 200_000, '画廊实时高档');
  await shot('lit');
  await page.clock.setSystemTime(rpc.start + 3_600_000);
  await visible(page, '#report[data-venue-report] img');
  await shot('report');
  await escape(page);
  await venue.getByRole('button', { name: /返回城市/ }).click();
  await settled(page, 'map');
  assert.equal((await marketDebug(page, 'gallery')).liveQuery.running, false);
  const targetedQueries = rpc.queries.filter(arg => arg.address);
  assert.equal(targetedQueries.length, targeted.requests);
  assert.ok(targetedQueries.every(arg => arg.address.length === 6 && Number(arg.toBlock) < discovery.coveredFromBlock));
  assert.ok(rpc.queries.every(arg => arg.topics.length === 2));
  log('画廊回填与实时', { backfill: replay.backfill, live: installed.score.count - replay.score.count, render: installed.render });
}

function agentsMock() {
  const start = Date.UTC(2026, 11, 9, 12, 40), baseBlock = 931_000;
  let head = baseBlock;
  const word = value => '0x' + BigInt(value).toString(16).padStart(64, '0');
  const payload = '<img src=x onerror=alert(1)>UNTRUSTED_URI';
  const logs = [], queries = [], senderRequests = [];
  const sender = '0x' + 'ab12'.repeat(10);
  let releaseSender;
  const senderGate = new Promise(resolve => { releaseSender = resolve; });
  function add(topic, registry, block, index, id, owner = id + 500) {
    const topics = topic === AGENT_TOPICS.MetadataUpdate ? [topic] : registry === 'validation'
      ? [topic, word(owner), word(id)] : [topic, word(id), word(owner)];
    const row = { address: AGENT_REGISTRIES[registry], topics, blockNumber: exchangeHex(block),
      blockTimestamp: exchangeHex(start / 1000 + block - baseBlock), logIndex: exchangeHex(index),
      transactionHash: word(BigInt(block) * 10_000n + BigInt(id)), data: topic === AGENT_TOPICS.MetadataUpdate ? word(id)
        : '0x' + Buffer.from(payload).toString('hex') };
    logs.push(row);
    return row;
  }
  for (let i = 0; i < 6; i++) add(AGENT_TOPICS.Registered, 'identity', head - 26 + i, 0, 100 + i, 77);
  for (let i = 0; i < 6; i++) add(AGENT_TOPICS.Registered, 'identity', head - 300 + i, 0, 200 + i);
  add(AGENT_TOPICS.MetadataUpdate, 'identity', head - 3, 0, 100);
  add(AGENT_TOPICS.NewFeedback, 'reputation', head - 2, 0, 105);
  add(AGENT_TOPICS.ValidationRequest, 'validation', head - 1, 0, 105);
  add(TRANSFER_TOPIC, 'identity', head - 21, 1, 105, 77);
  add(AGENT_TOPICS.Approval, 'identity', head - 21, 2, 105, 77);

  return {
    start, queries, payload, sender, senderRequests, releaseSender,
    publish() {
      head += 15;
      const registration = add(AGENT_TOPICS.Registered, 'identity', head, 0, 999, 0x123456);
      add(AGENT_TOPICS.NewFeedback, 'reputation', head, 1, 999);
      for (let i = 0; i < 8; i++) add(AGENT_TOPICS.MetadataUpdate, 'identity', head, i + 2, 300 + i);
      return { head, tx: registration.transactionHash };
    },
    async respond(method, [arg] = []) {
      if (method === 'eth_blockNumber') return exchangeHex(head);
      if (method === 'eth_getBlockByNumber') return { timestamp: exchangeHex(start / 1000 + Number(arg) - baseBlock) };
      if (method === 'eth_getTransactionReceipt') return { ...mock.eth_getTransactionReceipt,
        logs: logs.filter(log => log.transactionHash === arg) };
      if (method === 'eth_getTransactionByHash') {
        senderRequests.push(arg);
        await senderGate;
        if (logs.some(log => log.transactionHash === arg)) return { hash: arg, from: sender };
      }
      if (method === 'eth_getLogs' && [arg.address].flat().some(address => AGENT_FILTERS[0].address.includes(address))) {
        queries.push(arg);
        return logs.filter(log => [arg.address].flat().includes(log.address) &&
          (!arg.topics || arg.topics[0] === log.topics[0]) &&
          Number(log.blockNumber) >= Number(arg.fromBlock) && Number(log.blockNumber) <= Number(arg.toBlock));
      }
    },
  };
}

async function checkAgents(page, chunks, rpc) {
  const dir = process.env.CITY_AGENTS_SHOTS ?? root + 'output/venue-agents';
  mkdirSync(dir, { recursive: true });
  const shot = name => page.screenshot({ path: dir + '/agents-' + name + '.png' });
  await page.clock.install({ time: rpc.start + 1000 });
  await open(page, '?place=map&lang=zh');
  await settled(page, 'map');
  assert.ok(![...chunks].some(path => /\/assets\/agents-.*\.js$/.test(path)));
  await page.getByRole('button', { name: '市政区', exact: true }).click();
  await page.locator('.city-flying').waitFor({ state: 'hidden' });
  const pin = page.locator('.city-pin[data-place=agents]');
  await pin.waitFor();
  const overlap = await pin.evaluate(own => {
    const a = own.getBoundingClientRect();
    return [...document.querySelectorAll('.city-labels button:not([hidden])')].filter(other => {
      const b = other.getBoundingClientRect();
      return other !== own && b.width && b.height && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    }).map(other => other.dataset.place);
  });
  assert.deepEqual(overlap, []);
  await shot('map');
  await pin.click();
  await page.locator('.city-panel h2').getByText('代理人事务所').waitFor();
  await page.waitForFunction(() => window.__debug.marketMap().samples.agents?.count > 0);
  assert.equal(await page.locator('.city-panel .city-metric').count(), 0);
  await page.locator('.city-flying').waitFor({ state: 'hidden' });
  await shot('entry');
  await mintEntry(page);
  await settled(page, 'agents');
  assert.equal(new URL(page.url()).searchParams.get('place'), 'agents');
  await page.waitForFunction(() => window.__debug.venue('agents')?.backfill?.status === 'ready');
  const replay = await marketDebug(page, 'agents');
  assert.deepEqual(replay.score, { registrations: 12, metadata: 1, feedback: 1, validation: 1,
    batch: 6, batchShare: .5, blocks: [930700, 930999] });
  assert.equal(replay.drawers, 12);
  assert.equal(replay.grayDrawers, 6);
  assert.equal(replay.robots, 0);
  assert.equal(replay.installed, 0);
  assert.ok(replay.backfill.bytes <= 80_000 && replay.backfill.requests <= 4);
  budget(replay.render, 'high', 220, 200_000, '事务所回填高档');
  const venue = page.locator('[data-venue=agents]');
  await checkDrawerFraming(page, 'agents');
  const notice = venue.getByText('登记只说明链上发生了这件事，不代表这个代理真实在运营。', { exact: false });
  await notice.waitFor();
  await shot('interior');

  assert.equal(rpc.senderRequests.length, 0);
  const detail = venue.locator('.venue-detail');
  const metadataRow = marketRows(page, 'agents').filter({ hasText: '资料变更' }).filter({ hasText: '#100' });
  await metadataRow.click();
  try {
    await detail.getByText('查询中…', { exact: true }).waitFor();
  } finally {
    rpc.releaseSender();
  }
  await detail.getByText(shortHex(rpc.sender), { exact: true }).waitFor();
  const lookup = detail.getByRole('link', { name: '查地址', exact: true });
  const senderLink = lookup.and(detail.locator('a[href*="addr=' + rpc.sender + '"]'));
  await lookup.and(detail.locator('a[href*="addr=' + AGENT_REGISTRIES.identity + '"]')).waitFor();
  await shot('detail-metadata');
  const venueUrl = page.url();
  await senderLink.click();
  const lookupPanel = page.locator('#lookup');
  await lookupPanel.waitFor({ state: 'visible' });
  await lookupPanel.locator('.lookup-address').getByRole('link', { name: shortHex(rpc.sender), exact: true }).waitFor();
  assert.equal(page.url(), venueUrl);
  assert.equal((await place(page)).current, 'agents');
  await escape(page);
  await lookupPanel.waitFor({ state: 'hidden' });
  await detail.getByRole('button', { name: '关闭', exact: true }).click();
  await metadataRow.click();
  await detail.getByText(shortHex(rpc.sender), { exact: true }).waitFor();
  assert.equal(rpc.senderRequests.length, 1);
  await detail.getByRole('button', { name: '关闭', exact: true }).click();
  assert.doesNotMatch(await metadataRow.innerText(), /0x[0-9a-f]{40}/i);

  const published = rpc.publish();
  await page.waitForFunction(head => window.__debug.venue('agents')?.liveQuery.cursor === head, published.head);
  await page.waitForFunction(() => window.__debug.venue('agents').phase === 'walk');
  const called = await marketDebug(page, 'agents');
  assert.equal(called.called, '999');
  assert.equal(called.flashes, 1);
  assert.equal(called.score.registrations, 13);
  assert.equal(called.robots, 8);
  budget(called.render, 'high', 220, 200_000, '事务所实时高档');
  await shot('calling');
  await page.waitForFunction(() => window.__debug.venue('agents').installed === 1);
  const row = marketRows(page, 'agents').filter({ hasText: '登记' }).filter({ hasText: '#999' });
  await row.click();
  const owner = '0x' + '123456'.padStart(40, '0');
  await detail.getByText(shortHex(owner), { exact: true }).waitFor();
  await detail.getByText(shortHex(rpc.sender), { exact: true }).waitFor();
  await detail.locator('a[href*="addr=' + owner + '"]').waitFor();
  await shot('detail-registration');
  assert.ok(!(await detail.innerText()).includes('UNTRUSTED_URI'));
  await detail.locator('a[href="' + NETS.mainnet.tx + published.tx + '"]').waitFor();
  await detail.getByText('整笔交易', { exact: true }).click();
  await detail.locator('.tx-anatomy li').filter({ hasText: '代理登记 #999' }).waitFor();
  await detail.locator('.tx-anatomy li').filter({ hasText: '代理评价 #999' }).waitFor();
  await notice.waitFor();
  await shot('detail');

  await page.clock.setSystemTime(rpc.start + 30 * 60_000);
  await visible(page, '#report[data-venue-report] img');
  await escape(page);
  await venue.getByRole('button', { name: /返回城市/ }).click();
  await settled(page, 'map');
  assert.equal((await marketDebug(page, 'agents')).liveQuery.running, false);
  assert.ok(rpc.queries.every(query => !query.topics && query.address.length === 3));
  log('代理人事务所回填与实时', { backfill: replay.backfill, gray: replay.grayDrawers, render: called.render });
}

function councilMock() {
  const base = 947_000;
  const start = Date.UTC(2026, 11, 9, 12, 40);
  let head = base;
  return {
    start, base,
    advance() { head += 4; return head; },
    respond(method, [tag, full] = []) {
      if (method === 'eth_blockNumber') return exchangeHex(head);
      if (method !== 'eth_getBlockByNumber') return;
      const height = tag === 'latest' ? head : Number(tag);
      if (full !== false || !Number.isSafeInteger(height)) return;
      const index = (height % 24 + 24) % 24;
      return {
        number: exchangeHex(height), timestamp: exchangeHex(start / 1000 + Math.floor((height - base) / 2)),
        miner: '0x' + (0x9120 + index * 137).toString(16) + index.toString(16).padStart(36, '0'),
        gasUsed: '0x52080', transactions: Array.from({ length: 1 + index % 8 }, (_, i) => '0x' + String(i).padStart(64, '0')),
        proposerName: '<img src=x>UNTRUSTED_PROPOSER',
      };
    },
  };
}

async function checkCouncil(page, chunks, rpc) {
  const dir = process.env.CITY_COUNCIL_SHOTS ?? root + 'output/venue-council';
  mkdirSync(dir, { recursive: true });
  const shot = name => page.screenshot({ path: dir + '/council-' + name + '.png' });
  const latest = [];
  page.on('request', request => {
    if (!rpcOrigins.has(new URL(request.url()).origin) || request.method() !== 'POST') return;
    const { method, params } = request.postDataJSON();
    if (method === 'eth_getBlockByNumber' && params?.[0] === 'latest') latest.push([request.url(), params]);
  });
  await page.clock.install({ time: rpc.start + 1000 });
  await open(page, '?place=map&lang=zh');
  await settled(page, 'map');
  assert.ok(![...chunks].some(path => /\/assets\/council-.*\.js$/.test(path)));
  assert.equal(latest.length, 0);
  await page.getByRole('button', { name: '市政区', exact: true }).click();
  await page.locator('.city-flying').waitFor({ state: 'hidden' });
  const pin = page.locator('.city-pin[data-place=council]');
  await pin.waitFor();
  assert.equal(await pin.innerText(), '出块议事厅');
  assert.deepEqual(await pin.evaluate(own => {
    const a = own.getBoundingClientRect();
    return [...document.querySelectorAll('.city-labels button:not([hidden])')].filter(other => {
      const b = other.getBoundingClientRect();
      return other !== own && b.width && b.height && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    }).map(other => other.textContent);
  }), []);
  await page.mouse.move(8, 850);
  await shot('map');
  await pin.click();
  await page.locator('.city-panel h2').getByText('出块议事厅').waitFor();
  await page.locator('.city-flying').waitFor({ state: 'hidden' });
  await shot('entry');
  assert.equal(latest.length, 0);

  await mintEntry(page);
  await settled(page, 'council');
  assert.equal(new URL(page.url()).searchParams.get('place'), 'council');
  const debug = () => marketDebug(page, 'council');
  await page.waitForFunction(() => window.__debug.venue('council')?.backfill.status === 'ready');
  const initial = await debug();
  assert.equal(initial.backfill.events, 40);
  assert.equal(initial.observed, 41);
  assert.equal(initial.unobserved, 0);
  assert.equal(initial.seats, 24);
  assert.ok(initial.backfill.bytes <= 80_000);
  budget(initial.render, 'high', 220, 200_000, '议事厅回填高档');
  const venue = page.locator('[data-venue=council]');
  await venue.getByText('Arc 主网由许可制验证者出块；本页只显示链上的提议者地址。').waitFor();
  await shot('interior');

  const next = rpc.advance();
  await page.waitForFunction(head => {
    const result = window.__debug.venue('council');
    return result.blockNumber === head && result.gavel.moving && result.gavel.progress >= .3;
  }, next);
  const moving = await debug();
  assert.equal(moving.observed, 42);
  assert.equal(moving.unobserved, 3);
  assert.equal(moving.backfill.requests, initial.backfill.requests);
  budget(moving.render, 'high', 220, 200_000, '议事厅飞槌高档');
  await shot('gavel');
  await page.waitForFunction(() => !window.__debug.venue('council').gavel.moving);
  assert.notEqual((await debug()).gavel.seat, initial.gavel.seat);
  assert.notDeepEqual((await debug()).gavel.position, initial.gavel.position);
  await venue.getByRole('button', { name: '席位表' }).click();
  assert.equal(await venue.locator('.council-seats tbody tr').count(), 24);
  await venue.getByRole('button', { name: '区块流水' }).click();
  await marketRows(page, 'council').filter({ hasText: '#' + next }).click();
  const detail = venue.locator('.venue-detail');
  await detail.getByText('Gas 用量', { exact: true }).waitFor();
  await detail.locator('a[href="' + new URL('/block/' + next, NETS.mainnet.tx).href + '"]').waitFor();
  assert.match(await detail.innerText(), /0x[0-9a-f]{4}…[0-9a-f]{4}/);
  await detail.getByRole('link', { name: '查地址' }).waitFor();
  await detail.getByRole('button', { name: '复制地址', exact: true }).waitFor();
  assert.doesNotMatch(await detail.innerText(), /UNTRUSTED_PROPOSER/);
  await venue.getByText('未观察到的区块', { exact: true }).waitFor();
  await shot('detail');

  await page.clock.setSystemTime(rpc.start + 30 * 60_000);
  await visible(page, '#report[data-venue-report] img');
  await escape(page);
  await venue.getByRole('button', { name: '议事厅时段报告' }).click();
  await visible(page, '#report[data-venue-report] img');
  await escape(page);
  await venue.getByRole('button', { name: /返回城市/ }).click();
  await settled(page, 'map');
  const stopped = await debug();
  assert.equal(stopped.running, false);
  await page.clock.runFor(2100);
  assert.equal((await debug()).requests, stopped.requests);
  assert.ok(latest.length >= 2 && latest.every(([url, params]) =>
    new URL(url).origin === NETS.mainnet.rpc && params[1] === false));
  await pin.getByText('上次观察到 24 位提议者').waitFor();
  log('出块议事厅回填与实时', { backfill: initial.backfill, render: moving.render, unobserved: moving.unobserved });
}

function lendingShot(page, name) {
  const dir = process.env.CITY_LENDING_SHOTS ?? root + 'output/venue-lending';
  return page.screenshot({ path: dir + '/lending-' + name + '.png', animations: 'disabled' });
}

function lendingMock() {
  const fixture = name => JSON.parse(readFileSync(new URL('./fixtures/lending/' + name + '.json', import.meta.url)));
  const markets = fixture('markets');
  const prices = new Map();
  for (const [prefix, oracle, raw] of [
    ['0xc2db', '0x2aa87ff48933ce6aba240bee916fc2e6ec1e51ab', 473842116216900000000000000000000000000n],
    ['0x28b6', '0x828e006717949907a8e21cfeb553dc66f02cfddb', 1197060519619546747000000000000000000n],
    ['0x2f19', '0xc32ae48b5049094ae4a7d44b6e2fde20672f2110', 1419818920820000000000000000n],
  ]) {
    const [, market] = Object.entries(markets).find(([id]) => id.startsWith(prefix));
    market.params = market.params.slice(0, 130) + oracle.slice(2).padStart(64, '0') + market.params.slice(194);
    prices.set(oracle, raw);
  }
  const logs = fixture('logs').filter(entry => !(entry.topics[1].startsWith('0x2f192dcd77') &&
    parseLending(entry)?.kind === 'lendingAccrueInterest'));
  const borrow = logs.find(entry => parseLending(entry)?.kind === 'lendingBorrow');
  const last = logs.at(-1);
  const initial = Number(last.blockNumber);
  const start = Number(last.blockTimestamp) * 1000 + 1000;
  const hex = value => '0x' + value.toString(16);
  const queries = [], batches = [];
  let head = initial;
  return {
    start, queries, batches, historyCount: logs.length,
    advance() {
      const entry = { ...borrow, blockNumber: hex(++head), blockTimestamp: hex(Math.floor((start + 62_000) / 1000)),
        transactionHash: '0x' + '29'.repeat(32) };
      logs.push(entry);
      const market = markets[entry.topics[1]];
      const increased = (BigInt('0x' + market.state.slice(130, 194)) + 1_000_000_000n).toString(16).padStart(64, '0');
      market.state = market.state.slice(0, 130) + increased + market.state.slice(194);
      const oracle = '0x' + market.params.slice(154, 194);
      prices.set(oracle, prices.get(oracle) * 1004n / 1000n);
      return entry;
    },
    respond(method, [arg] = []) {
      if (method === 'eth_blockNumber') return hex(head);
      if (method === 'eth_getBlockByNumber') {
        return { timestamp: hex(Math.floor((start + (Number(arg) - initial) * 550) / 1000)) };
      }
      if (method === 'eth_getLogs' && [].concat(arg.address).includes(LENDING_CONTRACT)) {
        queries.push(arg);
        return logs.filter(entry => Number(entry.blockNumber) >= Number(arg.fromBlock) && Number(entry.blockNumber) <= Number(arg.toBlock));
      }
      if (method === 'eth_getTransactionReceipt') {
        const entry = logs.find(item => item.transactionHash === arg);
        if (entry) return { status: '0x1', gasUsed: '0x5208', effectiveGasPrice: '0x1', logs: [entry] };
      }
      if (method !== 'eth_call') return;
      if (arg.to === MULTICALL3) {
        const calls = multicallItems(arg.data);
        if (calls.some(call => call.to === LENDING_CONTRACT)) batches.push(calls);
      }
      if (arg.data === '0xa035b1fe') {
        const price = prices.get(arg.to);
        if (price != null) return '0x' + price.toString(16).padStart(64, '0');
      }
      if (arg.to === LENDING_CONTRACT) {
        const market = markets['0x' + arg.data.slice(10)];
        if (arg.data.startsWith(MARKET_PARAMS)) return market?.params;
        if (arg.data.startsWith(MARKET_STATE)) return market?.state;
      }
    },
  };
}

async function checkLending(page, chunks, rpc) {
  await page.clock.install({ time: rpc.start });
  await open(page, '?place=map&lang=zh');
  await settled(page, 'map');
  budget((await place(page)).render, 'high', 280, 300_000, '借贷行加入后地图高档');
  const pin = page.locator('.city-pin[data-place=lending]');
  await pin.waitFor();
  await lendingShot(page, 'map-high');
  assert.ok(![...chunks].some(path => /\/assets\/lending-.*\.js$/.test(path)));
  await page.getByRole('button', { name: '金融区', exact: true }).click();
  await page.locator('.city-flying').waitFor({ state: 'hidden' });
  await pin.waitFor();
  assert.deepEqual(await pin.evaluate(own => {
    const a = own.getBoundingClientRect();
    return [...document.querySelectorAll('.city-labels button:not([hidden])')].filter(other => {
      const b = other.getBoundingClientRect();
      return other !== own && b.width && b.height && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    }).map(other => other.textContent);
  }), []);
  await pin.click();
  await page.locator('.city-panel h2').getByText('借贷行').waitFor();
  await page.locator('.city-flying').waitFor({ state: 'hidden' });
  assert.ok((await place(page)).render.lod.nearIds.includes('lending'));
  await lendingShot(page, 'entry');
  assert.equal(rpc.queries.length, 0);
  assert.equal(rpc.batches.length, 0);

  await mintEntry(page);
  await settled(page, 'lending');
  assert.equal(new URL(page.url()).searchParams.get('place'), 'lending');
  await page.waitForFunction(() => window.__debug.venue('lending')?.marketRead.loaded >= 3);
  const debug = () => marketDebug(page, 'lending');
  const initial = await debug();
  assert.equal(initial.backfill.status, 'ready');
  assert.equal(initial.backfill.events, rpc.historyCount);
  assert.ok(initial.backfill.bytes <= 80_000 && initial.backfill.requests <= 4);
  assert.ok(rpc.queries.every(arg => arg.topics == null && Number(arg.toBlock) - Number(arg.fromBlock) < 7000));
  assert.deepEqual(rpc.batches.map(batch => batch.length), [6]);
  assert.equal(initial.counters, 3);
  assert.equal(initial.queued, 0);
  budget(initial.render, 'high', 220, 200_000, '借贷行高档内景');
  const venue = page.locator('[data-venue=lending]');
  await checkDrawerFraming(page, 'lending');
  await venue.getByText('借贷行只展示链上数据，不构成任何借贷建议。', { exact: true }).last().waitFor();
  await venue.getByRole('button', { name: '市场', exact: true }).click();
  const market = venue.locator('.lending-markets');
  for (const text of ['cirBTC', 'syrupUSDC', 'WETH', '待计息']) await market.getByText(text, { exact: true }).waitFor();
  await market.getByText('抵押品报价', { exact: true }).first().waitFor();
  await market.getByText('—', { exact: true }).first().waitFor();
  await page.clock.fastForward(61_000);
  for (const text of ['47,384.21 USDC', '1.197 USDC', '1,419.82 USDC']) {
    await market.getByText(text, { exact: true }).waitFor();
  }
  assert.equal(await market.getByText('0.0%', { exact: true }).count(), 3);
  await market.getByText('报价来自该市场配置的预言机，每 60 秒读取一次。', { exact: true }).waitFor();
  await lendingShot(page, 'markets');
  await venue.getByRole('button', { name: '流水记录', exact: true }).click();

  const detail = venue.locator('.venue-detail');
  await lendingShot(page, 'interior');
  await marketRows(page, 'lending').filter({ hasText: '存入抵押' }).first().click();
  await detail.getByText(/约合 [\d,.]+ USDC（按当前报价）/).waitFor();
  await escape(page);

  const entry = rpc.advance();
  await page.waitForFunction(() => {
    const result = window.__debug.venue('lending');
    return result?.activeKinds.includes('lendingBorrow') && result.visiblePackets > 0;
  });
  budget((await debug()).render, 'high', 220, 200_000, '借贷行实时动作高档');
  await lendingShot(page, 'action');
  const row = marketRows(page, 'lending').first();
  await row.getByText('借款', { exact: true }).waitFor();
  await row.click();
  await detail.getByText('市场 ID', { exact: true }).waitFor();
  await detail.getByText('操作地址', { exact: true }).waitFor();
  // 普通点击在场内打开，新标签页仍能使用球场深链。
  assert.ok(await detail.locator('a[href*="addr=0x"]').count() >= 2, '借贷行详情卡缺少查地址入口');
  await detail.locator('a[href="' + NETS.mainnet.tx + entry.transactionHash + '"]').waitFor();
  await detail.locator('.tx-anatomy summary').click();
  await detail.locator('.tx-anatomy li').getByText('借款', { exact: true }).waitFor();
  await lendingShot(page, 'detail');
  await page.clock.fastForward(61_000);
  await page.waitForFunction(() => window.__debug.venue('lending')?.marketRead.loaded >= 9);
  assert.ok((await debug()).markets[entry.topics[1]] > initial.markets[entry.topics[1]]);
  assert.deepEqual(rpc.batches.map(batch => batch.length), [6, 6, 6]);
  for (const batch of rpc.batches.slice(1)) {
    assert.equal(batch.filter(call => call.data.startsWith(MARKET_STATE)).length, 3);
    assert.equal(batch.filter(call => call.data === '0xa035b1fe').length, 3);
  }
  await escape(page);
  await venue.getByRole('button', { name: '市场', exact: true }).click();
  await market.getByText('+0.4%', { exact: true }).waitFor();

  await venue.getByRole('button', { name: /返回城市/ }).click();
  await settled(page, 'map');
  const stopped = await debug();
  assert.equal(stopped.liveQuery.running, false);
  assert.equal(stopped.marketRead.running, false);
  const before = [rpc.queries.length, rpc.batches.length];
  await page.clock.fastForward(61_000);
  assert.deepEqual([rpc.queries.length, rpc.batches.length], before);
  assert.ok(await page.evaluate(() => window.__debug.marketMap().samples.lending?.utilization > 0));

  await open(page, '?place=lending&lang=en');
  await settled(page, 'lending');
  await page.getByText('Lending Hall displays on-chain data only and does not provide lending advice.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Markets', exact: true }).click();
  await market.getByText('Prices come from each market’s configured oracle and are read every 60 seconds.', { exact: true }).waitFor();
}

function workshopMock({ empty = false } = {}) {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/workshop/logs.json', import.meta.url)));
  const start = Date.UTC(2026, 11, 9, 14, 40);
  const initial = Number(fixture.at(-1).blockNumber) + 20;
  const hex = value => '0x' + value.toString(16);
  const timestamp = block => hex(Math.floor((start + (block - initial) * 500) / 1000));
  const logs = empty ? [] : fixture.map(entry => ({ ...entry, blockTimestamp: timestamp(Number(entry.blockNumber)) }));
  const older = initial - 11_200;
  if (!empty) logs.unshift({ ...logs[0], blockNumber: hex(older), blockTimestamp: timestamp(older), transactionHash: '0x' + 'ab'.repeat(32) });
  const queries = [], names = [];
  let head = initial, hold;
  const olderPage = new Promise(resolve => { hold = resolve; });
  const { promise: historyStarted, resolve: markHistoryStarted } = Promise.withResolvers();
  return {
    start, queries, names, historyStarted, continueHistory: hold,
    advance() {
      head += 35;
      const entry = { ...logs[0], blockNumber: hex(head), blockTimestamp: timestamp(head), transactionHash: '0x' + 'cd'.repeat(32) };
      logs.push(entry);
      return entry;
    },
    async respond(method, [arg] = []) {
      if (method === 'eth_blockNumber') return hex(head);
      if (method === 'eth_getBlockByNumber') return { timestamp: timestamp(Number(arg)) };
      if (method === 'eth_getLogs' && JSON.stringify(arg.topics) === JSON.stringify(WORKSHOP_FILTER.topics)) {
        queries.push(arg);
        if (Number(arg.toBlock) < initial) {
          markHistoryStarted();
          await olderPage;
        }
        return logs.filter(entry => Number(entry.blockNumber) >= Number(arg.fromBlock) && Number(entry.blockNumber) <= Number(arg.toBlock));
      }
    },
    respondSourcify(url) {
      assert.match(url.pathname, /^\/server\/v2\/contract\/5042\/0x[0-9a-f]{40}$/);
      assert.equal(url.search, '?fields=metadata');
      names.push(url.pathname);
      return { metadata: { settings: { compilationTarget: { 'Fixture.sol': '<WorkshopFixture>' } } } };
    },
  };
}

async function checkWorkshop(page, chunks, rpc) {
  const dir = process.env.CITY_WORKSHOP_SHOTS;
  const shot = name => dir && page.screenshot({ path: dir + '/' + name + '.png', animations: 'disabled' });
  const debug = () => marketDebug(page, 'workshop');
  await page.clock.install({ time: rpc.start });
  await open(page, '?place=map&lang=zh');
  await settled(page, 'map');
  await page.locator('#city-boot[data-phase=ready]').waitFor({ state: 'attached' });
  const map = (await place(page)).render;
  budget(map, 'high', 280, 300_000, '工坊加入后地图高档');
  assert.ok(map.lod.far > 0 && !map.lod.nearIds.includes('workshop'));
  const pin = page.locator('.city-pin[data-place=workshop]');
  await pin.waitFor();
  await shot('map');
  const mesh = await page.evaluate(() => window.__debug.placeScreen('workshop'));
  await page.mouse.move(mesh.x, mesh.y);
  await page.waitForFunction(() => window.__debug.place().hover === 'workshop');
  assert.ok(![...chunks].some(path => /\/assets\/workshop-.*\.js$/.test(path)));
  assert.equal(rpc.queries.length, 0);
  try {
    await pin.hover({ force: true });
    await page.locator('.city-hover').getByText('开发者工坊', { exact: true }).waitFor();
    await pin.click({ force: true });
    await page.locator('.city-panel h2').getByText('开发者工坊').waitFor();
    await page.locator('.city-flying').waitFor({ state: 'hidden' });
    assert.ok((await place(page)).render.lod.nearIds.includes('workshop'));
    await shot('workshop-exterior');
    await mintEntry(page);
    await settled(page, 'workshop');
    assert.equal(new URL(page.url()).searchParams.get('place'), 'workshop');
    await page.waitForFunction(() => window.__debug.venue('workshop')?.score.launches >= 5);
    const first = await debug();
    assert.equal(first.backfill.stage, 'reading');
    await page.locator('[data-venue=workshop] .venue-scoreboard').getByText('正在读取更早的记录…', { exact: true }).waitFor();
    await shot('workshop-reading');
    assert.equal(first.score.launches, 5);
    assert.equal(first.score.contracts, 6);
    assert.equal(first.score.upgrades, 2);
    assert.equal(first.score.establishments, 1);
    assert.equal(first.rack, 5);
    assert.equal(first.ambient.actors, 4);
    assert.equal(first.queued, 0);
  } finally { rpc.continueHistory(); }
  await page.waitForFunction(() => window.__debug.venue('workshop')?.backfill.stage === 'complete');
  const after = await debug();
  assert.equal(after.score.launches, 6);
  assert.ok(after.backfill.requests <= 20 && after.backfill.bytes <= 400_000);
  assert.ok(rpc.queries.every(arg => !arg.address && Number(arg.toBlock) - Number(arg.fromBlock) < 9000));
  const venue = page.locator('[data-venue=workshop]');
  assert.equal(await venue.locator('.venue-score-scope').count(), 0);
  await venue.getByText('今日上线（笔）', { exact: true }).waitFor();
  await venue.getByText('今日新合约（个）', { exact: true }).waitFor();
  await checkDrawerFraming(page, 'workshop');

  const live = rpc.advance();
  await page.clock.fastForward(16_000);
  await page.waitForFunction(() => window.__debug.venue('workshop')?.phase === 'workshopAssembly');
  const action = await debug();
  budget(action.render, 'high', 280, 300_000, '工坊实时装配高档');
  await shot('workshop-interior');
  const point = await page.waitForFunction(() => window.__debug.venue('workshop')?.machinePoint);
  const [x, y] = await point.jsonValue();
  await page.mouse.move(x, y);
  await page.locator('.venue-pick-tip').waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [x, y]), 'pointer');
  await page.mouse.click(x, y);
  const detail = venue.locator('.venue-detail');
  await detail.getByText('<WorkshopFixture>', { exact: true }).waitFor();
  await detail.locator('a[href="' + NETS.mainnet.tx + live.transactionHash + '"]').waitFor();
  await shot('workshop-detail');
  await escape(page);
  await page.waitForFunction(() => window.__debug.venue('workshop')?.rack === 7);
  const rackPoint = (await debug()).machinePoint;
  await page.mouse.move(...rackPoint);
  await page.mouse.click(...rackPoint);
  await detail.getByText('<WorkshopFixture>', { exact: true }).waitFor();
  assert.equal(rpc.names.length, 1);
  await escape(page);

  await page.clock.fastForward(12 * 60_000);
  await page.waitForFunction(() => window.__debug.venue('workshop')?.welding && window.__debug.venue('workshop')?.sparks > 0);
  await venue.getByText(/距上一次上线 12 分钟/).waitFor();
  const quiet = await debug();
  await shot('workshop-quiet');
  log('工坊实测', { map: { calls: map.calls, triangles: map.triangles },
    workshop: { calls: action.render.calls, triangles: action.render.triangles },
    quiet: { calls: quiet.render.calls, triangles: quiet.render.triangles } });
  await escape(page);
  await settled(page, 'map');
  const stopped = rpc.queries.length;
  await page.clock.fastForward(31_000);
  assert.equal(rpc.queries.length, stopped);
}

async function checkWorkshopCancel(page, rpc) {
  try {
    await page.clock.install({ time: rpc.start });
    await open(page, '?place=workshop&lang=zh');
    await settled(page, 'workshop');
    await page.waitForFunction(() => {
      const workshop = window.__debug.venue('workshop');
      return workshop.backfill.stage === 'reading' && workshop.quiet && workshop.sparks > 0;
    });
    const before = await marketDebug(page, 'workshop');
    assert.equal(before.score.launches, 0);
    assert.equal(before.ambient.moving, 4);
    await page.locator('[data-venue=workshop] .venue-drawer').getByText('正在读取更早的记录…', { exact: true }).waitFor();
    await withDeadline(8000, () => rpc.historyStarted);
    assert.equal(rpc.queries.length, 2);
    await escape(page);
    await settled(page, 'map');
  } finally { rpc.continueHistory(); }
  await page.clock.fastForward(31_000);
  assert.equal(rpc.queries.length, 2);
  assert.equal((await marketDebug(page, 'workshop')).liveQuery.running, false);
}

function launchpadMock({ holdTransfers = false, dense = false } = {}) {
  let head = launchpadHead, release;
  const older = new Promise(resolve => { release = resolve; });
  const requests = [], logs = [...launchpadLogs];
  return {
    requests, release,
    advance() { head = Number(liveLaunch.blockNumber); logs.push(liveLaunch); },
    async respond(method, [arg] = []) {
      if (method === 'eth_blockNumber') return launchpadHex(head);
      if (method === 'eth_getBlockByNumber') return { timestamp: launchpadStamp(Number(arg)) };
      if (method === 'eth_getTransactionByHash' && arg === liveLaunch.transactionHash) {
        requests.push({ method, arg });
        return { from: launchpadSender, hash: arg };
      }
      if (method === 'eth_call' && launchpadTokens.includes(arg?.to)) {
        const data = launchpadMetadata[launchpadTokens.indexOf(arg.to)];
        if (arg.data === '0x06fdde03') return launchpadAbiName(data[0]);
        if (arg.data === '0x95d89b41') return launchpadAbiName(data[1]);
        if (arg.data === '0x313ce567') return '0x' + '12'.padStart(64, '0');
      }
      if (method !== 'eth_getLogs') return;
      const addresses = [arg.address].flat();
      const launch = JSON.stringify(arg.topics) === JSON.stringify(launchTopics);
      const transfers = addresses.some(address => launchpadTokens.includes(address));
      if (!launch && !transfers) return;
      requests.push({ method, arg, launch, transfers });
      assert.ok(Number(arg.toBlock) - Number(arg.fromBlock) < 9000);
      if (launch) {
        assert.equal(arg.address, undefined);
        if (Number(arg.toBlock) < launchpadHead) await older;
      }
      if (transfers && holdTransfers) await older;
      if (transfers && dense) {
        const block = Number(arg.toBlock) - 3;
        const sample = launchpadLogs.at(-1);
        return [{ ...sample, blockNumber: launchpadHex(block), blockTimestamp: launchpadStamp(block),
          transactionHash: '0x' + block.toString(16).padStart(64, '0'), padding: 'x'.repeat(99_000) }];
      }
      return logs.filter(row => Number(row.blockNumber) >= Number(arg.fromBlock) && Number(row.blockNumber) <= Number(arg.toBlock)
        && (launch ? row.topics[1] === launchTopics[1] : addresses.includes(row.address)));
    },
  };
}

async function checkBackfillRetry(page, id, start, fixture) {
  const venue = page.locator(`[data-venue=${id}]`);
  const score = venue.locator('.venue-scoreboard');
  const dir = id === 'launchpad' ? process.env.CITY_LAUNCHPAD_SHOTS : process.env.CITY_WORKSHOP_SHOTS;
  const shot = name => dir && page.screenshot({ path: dir + '/' + name + '.png', animations: 'disabled' });
  await page.clock.install({ time: start });
  try {
    await open(page, `?place=${id}&lang=zh`);
    await settled(page, id);
    await score.getByText('读取失败，5 秒后重试', { exact: true }).waitFor();
    assert.ok((await score.locator('dd').allTextContents()).slice(0, 3).every(value => value === '—'));
    await shot('retry');
    await page.clock.fastForward(5100);
    if (id === 'launchpad') {
      await page.waitForFunction(() => window.__debug.venue('launchpad')?.transfers?.limited);
      await score.getByText('活跃代币', { exact: true }).waitFor();
      assert.equal(await venue.locator('.venue-feed-notice').count(), 0);
      await shot('transfer-scope');
    } else {
      await score.getByText('正在读取更早的记录…', { exact: true }).waitFor();
      await venue.locator('.venue-drawer').getByText('正在读取更早的记录…', { exact: true }).waitFor();
      fixture.continueHistory();
      await page.waitForFunction(() => window.__debug.venue('workshop')?.backfill.stage === 'complete');
      assert.equal(await score.locator('.venue-score-scope').count(), 0);
      await venue.getByText('本时段没有记录', { exact: true }).waitFor();
      await shot('empty-complete');
    }
  } finally {
    if (id === 'launchpad') fixture.release();
    else fixture.continueHistory();
  }
}

function venueLookupMock(launchpad, lending) {
  const codeReads = [], indexReads = [];
  let active = launchpad;
  let indexedHead = launchpadHead;
  return {
    codeReads, indexReads,
    launchpad() { launchpad.release(); launchpad.advance(); indexedHead = Number(liveLaunch.blockNumber); },
    lending() { active = lending; indexedHead = Number(lending.advance().blockNumber); },
    startLending: lending.start,
    async respond(method, params) {
      if (method === 'eth_getCode') {
        codeReads.push(params[0]);
        return params[0] === liveLaunch.address ? '0x6001' : '0x';
      }
      if (method === 'eth_getTransactionReceipt') {
        return { status: '0x1', gasUsed: '0x5208', effectiveGasPrice: '0x1', logs: [] };
      }
      return active.respond(method, params);
    },
    page(query) {
      const addr = query.get('addr');
      indexReads.push(addr);
      if (addr === liveLaunch.address) return { items: [], cursor: null };
      assert.equal(query.get('limit'), '500');
      const sent = query.get('dir') === 'out';
      const items = (sent ? [51, 52] : [66, 67, 51]).map((index, i) => {
        const block = indexedHead - i - (sent ? 1 : 3);
        const peer = whaleAddress(index);
        return { id: 'venue:' + block, hash: '0x' + block.toString(16).padStart(64, '0'), block,
          from: sent ? addr : peer, to: sent ? peer : addr, amountRaw: String((i % 2 + 1) * 1_250_000), kind: 'erc20' };
      });
      return { items, cursor: null };
    },
  };
}

async function checkVenueLookup(page, fixture) {
  const panel = page.locator('#lookup');
  const shot = async name => {
    const dir = process.env.CITY_LOOKUP_SHOTS;
    if (!dir) return;
    const graph = name.endsWith('-lookup');
    await page.screenshot({ path: dir + '/' + name + '.png', animations: graph ? 'allow' : 'disabled' });
  };
  async function lookup(link, id) {
    const href = await link.getAttribute('href');
    const addr = new URL(href, page.url()).searchParams.get('addr');
    assert.ok(addr);
    const url = page.url();
    await link.click();
    await panel.waitFor({ state: 'visible' });
    assert.equal(page.url(), url);
    assert.equal(new URL(url).searchParams.get('place'), id);
    assert.equal((await place(page)).renderPaused, true);
    assert.equal(await panel.locator('.lookup-seat').count(), 0);
    assert.equal(await panel.locator('[data-layout=pitch]').isVisible(), false);
    assert.equal(await panel.locator('.ledger-kind').count(), 0);
    return addr;
  }

  await page.clock.install({ time: launchpadStart + 20_000 });
  fixture.launchpad();
  await open(page, '?place=launchpad&lang=zh');
  await settled(page, 'launchpad');
  const launchpad = page.locator('[data-venue=launchpad]');
  const rocket = launchpad.locator('.venue-feed-row').filter({ hasText: '<Rocket>' }).first();
  await rocket.click();
  const detail = launchpad.locator('.venue-detail');
  const creatorLink = detail.locator('a[href*="addr=' + launchpadSender + '"]');
  assert.equal(await lookup(creatorLink, 'launchpad'), launchpadSender);
  await panel.locator('.pass-node[data-node="' + launchpadSender + '"]').waitFor();
  await panel.locator('.ledger-row').first().waitFor();
  assert.equal(await panel.locator('.pass-node').count(), 5);
  await panel.getByRole('heading', { name: '转账关系图' }).waitFor();
  const legend = panel.locator('.pass-legend');
  await legend.waitFor();
  assert.deepEqual(await legend.locator('span').allTextContents(), ['中心', '收款方', '付款方', '双向', '其他', '颜色 = 方向 · 粗细 = 金额']);
  const flow = panel.locator('.pass-flow').first(), pulses = panel.locator('.pass-pulse'), pulse = pulses.first();
  assert.equal(await pulses.count(), 2);
  assert.notEqual(await pulse.evaluate(el => getComputedStyle(el).animationDelay),
    await pulses.last().evaluate(el => getComputedStyle(el).animationDelay));
  assert.equal(await flow.evaluate(el => getComputedStyle(el).animationName), 'passFlow');
  assert.equal(await pulse.evaluate(el => getComputedStyle(el).animationName), 'passPulse');
  assert.equal(await panel.locator('.pass-node[data-relation="both"]').count(), 1);
  assert.ok((await panel.locator('.pass-role').allTextContents()).every(label => label === ''));
  assert.doesNotMatch(await panel.locator('.lookup-summary').innerText(), /传球|抢断/);
  assert.match(await panel.locator('.ledger-time').first().innerText(), /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
  await page.clock.runFor(5_000);
  const coverage = await panel.locator('.pass-map').evaluate(svg => {
    const area = svg.getBoundingClientRect();
    const halos = Array.from(svg.querySelectorAll('.pass-halo'), halo => halo.getBoundingClientRect());
    const fraction = (start, end, size) => (Math.max(...halos.map(rect => rect[end])) - Math.min(...halos.map(rect => rect[start]))) / area[size];
    return [fraction('left', 'right', 'width'), fraction('top', 'bottom', 'height')];
  });
  assert.ok(coverage.every(value => value >= 0.60 && value <= 0.75), JSON.stringify(coverage));
  assert.ok(await pulses.evaluateAll(rings => rings.every(ring => {
    const core = ring.closest('.pass-node').querySelector('.pass-core').getBoundingClientRect();
    const rect = ring.getBoundingClientRect();
    return Math.hypot(rect.x + rect.width / 2 - core.x - core.width / 2, rect.y + rect.height / 2 - core.y - core.height / 2) < 1;
  })));
  await shot('launchpad-lookup');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await flow.evaluate(el => getComputedStyle(el).animationName), 'none');
  assert.equal(await pulse.evaluate(el => getComputedStyle(el).animationName), 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const receipt = page.waitForResponse(response => response.request().method() === 'POST'
    && response.request().postDataJSON()?.method === 'eth_getTransactionReceipt');
  await panel.locator('.ledger-row').first().click();
  const anatomy = panel.getByRole('dialog', { name: '整笔交易' });
  await anatomy.locator('.tx-anatomy[open]').waitFor();
  await receipt;
  await escape(page);
  await anatomy.waitFor({ state: 'hidden' });
  assert.equal(await panel.isVisible(), true);
  assert.equal((await place(page)).renderPaused, true);
  await escape(page);
  await panel.waitFor({ state: 'hidden' });
  assert.equal((await place(page)).renderPaused, false);
  await detail.waitFor();
  await shot('after-close');
  await lookup(detail.locator('a[href*="addr=' + liveLaunch.address + '"]'), 'launchpad');
  await panel.locator('.lookup-graph').getByText('这是合约地址，没有 USDC 往来', { exact: true }).waitFor();
  await panel.locator('.lookup-scan-status').getByText('该地址没有 USDC 转账记录').waitFor();
  assert.equal(await panel.locator('.lookup-scan-numbers').count(), 0);
  assert.equal(await panel.locator('.lookup-range').isVisible(), false);
  await shot('contract');
  await escape(page);
  await panel.waitFor({ state: 'hidden' });
  await escape(page);
  await detail.waitFor({ state: 'hidden' });
  await settled(page, 'launchpad');
  await rocket.click();
  await lookup(detail.locator('a[href*="addr=' + liveLaunch.address + '"]'), 'launchpad');
  await panel.getByText('这是合约地址，没有 USDC 往来', { exact: true }).waitFor();
  const contractIndexReads = fixture.indexReads.filter(address => address === liveLaunch.address).length;
  await panel.getByRole('button', { name: '在球场打开', exact: true }).click();
  await settled(page, 'stadium');
  await panel.getByText('这是合约地址，没有 USDC 往来', { exact: true }).waitFor();
  assert.equal(fixture.codeReads.filter(address => address === liveLaunch.address).length, 1);
  assert.equal(fixture.indexReads.filter(address => address === liveLaunch.address).length, contractIndexReads);
  await shot('contract-stadium');

  fixture.lending();
  await page.clock.setSystemTime(fixture.startLending + 65_000);
  // 借贷行夹具的链头和时钟早于发射台，重新载入以重新建立城市总线的游标。
  await open(page, '?place=lending&lang=zh');
  await settled(page, 'lending');
  await marketRows(page, 'lending').filter({ hasText: '借款' }).first().click();
  const lendingDetail = page.locator('[data-venue=lending] .venue-detail');
  const operator = lendingDetail.locator('dt').getByText('操作地址', { exact: true });
  await operator.waitFor();
  const link = lendingDetail.locator('dt').filter({ hasText: /^操作地址$/ }).locator('xpath=following-sibling::dd[1]/descendant::a[contains(@href, "addr=")]');
  const addr = await lookup(link, 'lending');
  await panel.locator('.pass-node[data-node="' + addr + '"]').waitFor();
  await panel.locator('.ledger-row').first().waitFor();
  await panel.locator('.lookup-scan-status').getByText('已读到最早一笔').waitFor();
  const indexReads = fixture.indexReads.filter(address => address === addr).length;
  await panel.getByRole('button', { name: '在球场打开', exact: true }).click();
  await settled(page, 'stadium');
  await page.waitForFunction(addr => window.__debug.lookup()?.open && window.__debug.lookup().addr === addr, addr);
  await panel.locator('.lookup-seat').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('addr'), addr);
  assert.equal((await place(page)).renderPaused, false);
  assert.equal(fixture.codeReads.filter(address => address === addr).length, 1, '切换到球场复用同页合约检测');
  assert.equal(fixture.indexReads.filter(address => address === addr).length, indexReads, '切换到球场复用地址扫描结果');
  await panel.locator('.lookup-layout button[data-layout=pitch]').click();
  await panel.locator('.pass-map[data-layout=pitch] .pass-pitch').waitFor();
  assert.deepEqual((await legend.locator('span').allTextContents()).slice(0, 4), ['青队', '橙队', '实线：传球', '虚线：抢断']);
  assert.ok(await panel.locator('.pass-edge[stroke-dasharray="6 4"]').count() > 0);
  if (process.env.CITY_LOOKUP_SHOTS) await page.clock.runFor(5_000);
  await shot('stadium-lookup');
}

async function checkLaunchpad(page, chunks, fixture) {
  const directory = process.env.CITY_LAUNCHPAD_SHOTS;
  const shot = name => directory && page.screenshot({ path: directory + '/' + name + '.png', animations: 'disabled' });
  const debug = () => marketDebug(page, 'launchpad');
  await page.addInitScript(() => {
    const { fillText } = CanvasRenderingContext2D.prototype;
    const draws = window.__launchpadBoardDraws = [];
    const plates = window.__launchpadPlateDraws = [];
    let board;
    CanvasRenderingContext2D.prototype.fillText = function (value, ...args) {
      if (value === '今日发射榜') board = this.canvas;
      if (this.canvas === board) draws.push(value);
      // 地址牌使用独立画布，文本垂直居中。
      if (this.canvas.width === Math.round(256 * 2.13 / .48) && this.canvas.height === 256) {
        plates.push({ value, y: args[1] });
      }
      return fillText.call(this, value, ...args);
    };
  });
  await page.clock.install({ time: launchpadStart });
  await open(page, '?place=map&lang=zh');
  await settled(page, 'map');
  await page.waitForFunction(() => !window.__debug.place().render.lod.nearIds.includes('launchpad'));
  const map = (await place(page)).render;
  const label = page.locator('.city-pin[data-place=launchpad]');
  await label.waitFor();
  await shot('map');
  assert.ok(!map.lod.nearIds.includes('launchpad'));
  assert.ok(![...chunks].some(path => /\/assets\/launchpad-.*\.js$/.test(path)));
  let exterior;
  try {
    await label.hover({ force: true });
    await page.locator('.city-hover').getByText('meme 发射台', { exact: true }).waitFor();
    await label.click({ force: true });
    await page.locator('.city-panel h2').getByText('meme 发射台').waitFor();
    await page.locator('.city-flying').waitFor({ state: 'hidden' });
    exterior = (await place(page)).render;
    assert.ok(exterior.lod.nearIds.includes('launchpad'));
    await shot('exterior');
    assert.equal(fixture.requests.length, 0);
    await mintEntry(page);
    await settled(page, 'launchpad');
    assert.equal(new URL(page.url()).searchParams.get('place'), 'launchpad');
    await page.waitForFunction(() => window.__debug.venue('launchpad')?.score.today === 2);
    assert.equal((await debug()).backfill.stage, 'reading');
  } finally { fixture.release(); }
  await page.waitForFunction(() => window.__debug.venue('launchpad')?.backfill.stage === 'complete');
  await page.waitForFunction(() => window.__debug.venue('launchpad')?.score.active === 1);
  await page.waitForFunction(() => {
    const draws = window.__launchpadBoardDraws;
    // 榜单展示名称；在架的火箭牌只绘制一行缩略地址。
    return draws.includes('暂无发射') && draws.includes('曙光邮差') && !draws.includes('DAWN')
      && !draws.some(text => /^0x/.test(text))
      && window.__launchpadPlateDraws.length > 0
      && window.__launchpadPlateDraws.every(({ value, y }) => y === 128 && /^0x[0-9a-f]{4}…[0-9a-f]{4}$/.test(value));
  }, null, { timeout: 5000 });
  const venue = page.locator('[data-venue=launchpad]');
  const notice = '代币名称和符号由发币人自行设置，与任何真实公司、品牌或个人无关；只展示链上数据，不构成任何投资建议。';
  await venue.getByText(notice, { exact: true }).waitFor();
  const after = await debug();
  assert.equal(after.score.today, 5);
  assert.equal(after.score.hour, 2);
  assert.ok(after.backfill.requests <= 20 && after.backfill.bytes <= 200_000);
  // 小窗口逐个申请全局令牌，推进虚拟时间以完成整小时的离线回填。
  for (let i = 0; i < 100 && (await debug()).transfers.tracked !== 5; i++) {
    await page.clock.fastForward(2000);
    await page.waitForTimeout(45);
  }
  const transferHistory = (await debug()).transfers;
  assert.equal(transferHistory.tracked, 5, JSON.stringify(transferHistory));
  assert.ok(transferHistory.bytes > 0 && transferHistory.bytes <= 300_000);
  await shot('launchpad');
  await venue.getByRole('button', { name: '今日发射榜' }).click();
  await venue.locator('.launchpad-pages').getByText('1 / 2').waitFor();
  await venue.getByRole('button', { name: '下一页' }).click();
  await venue.locator('.launchpad-pages').getByText('2 / 2').waitFor();
  await venue.getByRole('button', { name: /纸火箭/ }).waitFor();
  await venue.getByRole('button', { name: '上一页' }).click();
  await venue.getByRole('button', { name: '发射流水' }).click();

  fixture.advance();
  await page.clock.fastForward(16_000);
  await page.waitForFunction(() => window.__debug.venue('launchpad')?.launching === true)
    .catch(async error => { throw new Error(`等待火箭升空失败：${JSON.stringify(await debug())}`, { cause: error }); });
  await venue.getByText('<Rocket>', { exact: true }).waitFor();
  await page.waitForFunction(() => window.__debug.venue('launchpad')?.flightHeight > 1.3);
  assert.ok(await page.evaluate(address => window.__launchpadPlateDraws.some(({ value, y }) => value === address && y === 128),
    shortHex(liveLaunch.address)));
  const flight = (await debug()).render;
  await shot('interior');
  await page.waitForFunction(() => window.__debug.venue('launchpad')?.launching === false);
  await page.waitForFunction(() => window.__debug.venue('launchpad')?.pickPoint?.length);
  const [x, y] = (await debug()).pickPoint;
  await page.mouse.move(x, y);
  await page.locator('.venue-pick-tip').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#gl').evaluate(canvas => getComputedStyle(canvas).cursor), 'pointer');
  await page.mouse.click(x, y);
  const detail = venue.locator('.venue-detail');
  await detail.locator('a[href="' + NETS.mainnet.tx + liveLaunch.transactionHash + '"]').waitFor();
  await detail.getByText(shortHex(launchpadSender), { exact: true }).waitFor();
  assert.ok(await detail.locator('a[href*="addr="]').count() >= 2);
  assert.equal(await detail.locator('img').count(), 0);
  assert.equal(fixture.requests.filter(row => row.method === 'eth_getTransactionByHash').length, 1);
  await shot('detail');
  await escape(page);
  await page.mouse.move(12, 380);
  await page.locator('.venue-pick-tip').waitFor({ state: 'hidden' });
  // 以夹具的链上时间为锚，避免回填或截图耗时把安静提示推到第 13 分钟。
  await page.clock.setSystemTime(Number(liveLaunch.blockTimestamp) * 1000 + 12 * 60_000 + 5000);
  await page.clock.fastForward(16_000);
  await venue.getByText(/距上一次发射 12 分钟/).waitFor();
  await page.waitForFunction(() => window.__debug.venue('launchpad')?.quiet);
  await shot('quiet');
  const quiet = await debug();
  budget(quiet.render, 'high', 280, 300_000, '发射台高档');
  const draw = ({ calls, triangles }) => ({ calls, triangles });
  log('发射台实测', { map: draw(map), exterior: draw(exterior), flight: draw(flight), quiet: draw(quiet.render),
    launch: { requests: after.backfill.requests, bytes: after.backfill.bytes }, transfers: transferHistory });
  await escape(page);
  await settled(page, 'map');
  const stopped = fixture.requests.length;
  await page.clock.fastForward(31_000);
  assert.equal(fixture.requests.length, stopped);
}

async function checkLaunchpadCancel(page, fixture) {
  try {
    await page.clock.install({ time: launchpadStart });
    await open(page, '?place=map&focus=launchpad&lang=en');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.feed()?.head > 0);
    await page.locator('.city-panel h2').getByText('Meme Launchpad', { exact: true }).waitFor();
    await mintEntry(page);
    await settled(page, 'launchpad');
    await page.waitForFunction(() => {
      const state = window.__debug.venue('launchpad');
      return state?.backfill.stage === 'reading' && state.score.today === 2;
    });
    await page.locator('[data-venue=launchpad]').getByText(/Token names and symbols are set by their creators/).waitFor();
    const cancelled = [];
    page.on('requestfailed', request => {
      if (request.method() !== 'POST') return;
      const filter = request.postDataJSON()?.params?.[0];
      if (filter?.topics?.[2] === launchTopics[2]) cancelled.push('launch');
      if ([filter?.address].flat().some(address => launchpadTokens.includes(address))) cancelled.push('transfer');
    });
    const bothStarted = () => fixture.requests.filter(row => row.launch).length >= 2 && fixture.requests.some(row => row.transfers);
    for (let i = 0; i < 80 && !bothStarted(); i++) await page.waitForTimeout(100);
    assert.ok(bothStarted(), JSON.stringify({ requests: fixture.requests, state: await marketDebug(page, 'launchpad') }));
    await escape(page);
    for (let i = 0; i < 80 && cancelled.length < 2; i++) await page.waitForTimeout(100);
    assert.deepEqual([...new Set(cancelled)].sort(), ['launch', 'transfer']);
    await settled(page, 'map');
  } finally { fixture.release(); }
  const stopped = fixture.requests.length;
  await page.clock.fastForward(31_000);
  assert.equal(fixture.requests.length, stopped);
}
