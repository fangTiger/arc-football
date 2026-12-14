// 端到端测试：启动 vite preview，用 headless Chromium 打开主网/测试网实时数据，截图并检查状态、详情卡、TV 模式、手机布局
// 用法：npm run e2e（会先 build）；E2E_LOOKUP_OFFLINE=1 只跑离线查地址。
import { spawn } from 'node:child_process';
import { mkdirSync, appendFileSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { chromium } from 'playwright';
import { MAX_BLOCKS, NETS, TRANSFER_TOPIC, USDC, USDC_NATIVE_LOG } from '../src/config.js';
import { buildBridgeFilter, buildL0Filter, REGISTRY } from '../src/city/registry.js';
import { BAZAAR_FILTERS } from '../src/venue/bazaar/filters.js';
import { KEYS_FILTERS } from '../src/venue/keys/filters.js';
import { reportBudgetOverages, warnOverBudget } from './helpers/render-budget.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const LOOKUP_ONLY = process.env.E2E_LOOKUP_OFFLINE === '1';
const shots = root + 'fbshots/', logDir = root + 'log/';
mkdirSync(shots, { recursive: true }); mkdirSync(logDir, { recursive: true });
const logFile = logDir + `e2e_${new Date().toISOString().slice(0, 10)}.log`;
const log = (...a) => { const line = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); console.log(line); if (!LOOKUP_ONLY) appendFileSync(logFile, line + '\n'); };
const SECS = Number(process.argv[2] || 30);
// 轻量模式（E2E_LIGHT=1）：跳过会大范围读取主网历史的 1d 查地址和 1e 战报用例，主网只跑短时轮询
const LIGHT = process.env.E2E_LIGHT === '1';
const fails = [];
const check = (ok, msg) => { log(ok ? '  ✓' : '  ✗', msg); if (!ok) fails.push(msg); };

const port = process.env.E2E_PORT ?? '8942';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', port, '--strictPort'], { cwd: root, stdio: 'pipe' });
await new Promise((resolve, reject) => {
  let error = '';
  server.stderr.on('data', data => { error += data; });
  server.stdout.on('data', data => { if (/Local/.test(data)) resolve(); });
  server.once('error', reject);
  server.once('exit', code => reject(new Error(error.trim() || `预览服务器退出：${code}`)));
});
const BASE = `http://127.0.0.1:${port}/`;

// 用真实 GPU（Metal）：SwiftShader 软件渲染跑后期链会越跑越慢，测不出真实帧率
const chrome = homedir() + '/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
let browser;

const mainnetTraffic = { requests: 0, bytes: 0 };
const mainnetOrigin = 'https://rpc.mainnet.arc.io';
function lookupFixture() {
  const address = digit => '0x' + digit.repeat(40);
  const [active, ordinary, fallback] = ['a', 'b', 'c'].map(address);
  const head = 1_000_000;
  const transfers = (center, count, start) => Array.from({ length: count }, (_, i) => {
    const block = start - i;
    const peer = address((i < count / 2 ? '12345' : '6789d')[i % 5]);
    const [from, to] = i % 2 ? [peer, center] : [center, peer];
    return { id: `fixture:${block}`, hash: '0x' + block.toString(16).padStart(64, '0'), block, from, to,
      amountRaw: String(1_000_000 * (i + 1)), kind: i % 2 ? 'native' : 'erc20' };
  });
  const indexed = new Map([[active, transfers(active, 2004, head - 100)], [ordinary, transfers(ordinary, 72, head - 200)]]);
  const hex = n => '0x' + n.toString(16);
  const topic = addr => '0x' + addr.slice(2).padStart(64, '0');
  const rpcRows = transfers(fallback, 8, head - 20);
  return {
    freq: new Map([[active, 5], [ordinary, 1], [fallback, 2]]),
    page(addr, dir, cursor, limit) {
      const items = (indexed.get(addr) ?? []).filter(row => row[dir === 'out' ? 'from' : 'to'] === addr);
      const start = Number(cursor ?? 0), end = start + Number(limit ?? 1000);
      return { items: items.slice(start, end), cursor: end < items.length ? String(end) : null, remaining: 80 };
    },
    rpc(method, [filter]) {
      if (method === 'eth_blockNumber') return hex(head);
      if (method === 'eth_getTransactionCount') return '0x1';
      if (method === 'eth_getCode') return '0x';
      if (method === 'eth_getBalance') return '0x0';
      if (method === 'eth_getTransactionReceipt') return null;
      if (method !== 'eth_getLogs') throw new Error('缺少查地址 RPC 模拟响应 ' + method);
      if (![USDC, USDC_NATIVE_LOG].includes(filter.address) || filter.topics?.[0] !== TRANSFER_TOPIC) return [];
      return rpcRows.flatMap(row => {
        const topics = [TRANSFER_TOPIC, topic(row.from), topic(row.to)];
        if (row.block < Number(filter.fromBlock) || row.block > Number(filter.toBlock)
            || !filter.topics.every((value, i) => value == null || topics[i] === value)) return [];
        const raw = BigInt(row.amountRaw) * (filter.address === USDC_NATIVE_LOG ? 10n ** 12n : 1n);
        return [{ address: filter.address, topics, data: hex(raw), transactionHash: row.hash, blockNumber: hex(row.block), logIndex: '0x0' }];
      });
    },
  };
}
const lookupMock = LOOKUP_ONLY ? lookupFixture() : null;
async function open(url, viewport, { emptyFeed = false, emptyIndex = false, onRequest, init, onFirstLookup } = {}) {
  const page = await browser.newPage({ viewport, ...(LOOKUP_ONLY ? { serviceWorkers: 'block' } : {}) });
  const errs = [];
  page.on('pageerror', (e) => { errs.push(e.message); log('  [页面错误]', e.message); });
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const { url } = message.location();
    const error = message.text();
    if (url.startsWith(BASE + 'api/recent?') && /status of 503\b/.test(error)) {
      const params = new URL(url).searchParams;
      // 曲线冷启动会重试，场所快照不可用时由对应的回填断言验证 RPC 回退。
      if (params.has('curve') || params.has('venue')) return;
    }
    errs.push(error);
  });
  if (LOOKUP_ONLY) await page.addInitScript(() => {
    window.__cityE2E = { cinema: { mediaBase: '' } };
  });
  if (lookupMock) await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === new URL(BASE).origin && url.pathname === '/api/transfers') {
      const query = url.searchParams;
      const { remaining, ...body } = lookupMock.page(query.get('addr'), query.get('dir'), query.get('cursor'), query.get('limit'));
      return route.fulfill({ json: body, headers: { 'x-index-quota': String(remaining) } });
    }
    if (url.origin === new URL(BASE).origin && ['GET', 'HEAD'].includes(request.method()) && !url.pathname.startsWith('/api/')) return route.continue();
    if (request.method() === 'POST' && /(^|\.)arc\.io$/.test(url.hostname)) {
      const { id, method, params = [] } = request.postDataJSON();
      try { return await route.fulfill({ json: { jsonrpc: '2.0', id, result: lookupMock.rpc(method, params) } }); }
      catch (error) { errs.push(error.message); return route.abort(); }
    }
    errs.push('已阻断未模拟请求 ' + url.origin + url.pathname);
    return route.abort();
  });
  // 仅在构造进球用例中隔离真实轮询，避免队列溢出或真实大额改变射门门槛。
  if (emptyFeed) await page.route(/^https:\/\/rpc\.mainnet\.arc\.io(?:\/|$)/, async route => {
    const { id, method } = route.request().postDataJSON();
    await route.fulfill({ json: { jsonrpc: '2.0', id, result: method === 'eth_blockNumber' ? '0x100' : [] } });
  });
  if (emptyIndex) await page.route(url => url.origin === new URL(BASE).origin && url.pathname === '/api/transfers', route =>
    route.fulfill({ json: { items: [], cursor: null } }));
  if (onRequest) page.on('request', onRequest);
  // 统计真实发往主网 RPC 的请求数和响应字节（被路由拦截的不算），用于报告主网流量
  const traffic = { requests: 0, bytes: 0 };
  const pendingTraffic = new Set();
  if (!emptyFeed && !LOOKUP_ONLY) page.on('requestfinished', request => {
    if (new URL(request.url()).origin !== mainnetOrigin || request.method() !== 'POST') return;
    const read = (async () => {
      try {
        const response = await request.response();
        if (!response || response.fromServiceWorker()) return;
        const body = await response.body();
        traffic.requests++; traffic.bytes += body.length;
        mainnetTraffic.requests++; mainnetTraffic.bytes += body.length;
      } catch { /* 页面已关闭 */ }
    })();
    pendingTraffic.add(read);
    void read.finally(() => pendingTraffic.delete(read));
  });
  if (onFirstLookup) await page.exposeBinding('__recordLookupFirst', (_, snapshot) => onFirstLookup(snapshot));
  if (init) await page.addInitScript(init);
  await page.goto(url, { waitUntil: 'load' });
  return { page, errs, async traffic() { await Promise.all(pendingTraffic); return { ...traffic }; } };
}
const state = (page) => page.evaluate(() => window.__debug.state());

try {
  browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  log(`\n===== e2e ${new Date().toISOString()} 运行 ${SECS} 秒 =====`);
  if (!LOOKUP_ONLY) {
  // ---- 1. 主网桌面 ----
  {
    const pollRequests = [], observationStart = performance.now();
    const { page, errs } = await open(BASE + '?capture', { width: 1440, height: 810 }, {
      onRequest(request) {
        if (request.method() !== 'POST' || new URL(request.url()).origin !== 'https://rpc.mainnet.arc.io') return;
        let method;
        try { method = request.postDataJSON()?.method; } catch { return; }
        if (method === 'eth_blockNumber' || method === 'eth_getLogs') pollRequests.push(performance.now());
      },
    });
    await page.waitForTimeout(6000);
    const st0 = await state(page);
    check(st0.tifo.raised && st0.tifo.reveal > 0.5, `开场举起看台拼图：${JSON.stringify(st0.tifo)}`);
    await page.screenshot({ path: shots + 'tifo.png' });
    await page.waitForTimeout(3000);
    const st1 = await state(page);
    check(st1.tifo.scroll > st0.tifo.scroll, `远端拼图在滚动：${st0.tifo.scroll} → ${st1.tifo.scroll}`);
    await page.screenshot({ path: shots + 'tifo-scroll.png' });
    const half = Math.round(SECS / 2) - 9;
    await page.waitForTimeout(half * 1000);
    await page.screenshot({ path: shots + 'main-desktop-a.png' });
    log('主网', half + 's', await state(page));
    await page.waitForTimeout((SECS - half) * 1000);
    const s = await state(page);
    log('主网', SECS + 's', s);
    await page.screenshot({ path: shots + 'main-desktop-b.png' });
    await page.screenshot({ path: shots + 'visual-wide.png' });
    check(s.render?.quality === 'high' && s.render.floodShadows === true, '高画质与四向影子已启用');
    check(s.render?.crowd <= 6000, `看台观众实例数 ${s.render?.crowd}`);
    check(s.rpcOk, 'RPC 正常');
    check(s.tifo.reveal >= 1 && s.tifo.raised, `远端拼图常驻：${JSON.stringify(s.tifo)}`);
    check(s.totalRead > 0, `读到转账 ${s.totalRead} 笔`);
    check(s.seen > 0, `上场动作 ${s.seen} 个`);
    check(s.crowdLights > 0, `看台闪光 ${s.crowdLights} 个`);
    check(s.seats > 3000 && s.seats <= 6000, `座位数 ${s.seats}`);
    check(s.drawCalls > 0, `每帧绘制调用 ${s.drawCalls}`);
    check(s.mem?.tris > 0, `每帧三角面 ${s.mem?.tris}`);
    warnOverBudget({ calls: s.drawCalls, triangles: s.render?.playerTriangles }, 300, 99_999, '体育场主网桌面（球员三角面）');
    check(s.fps >= 45, `帧率 ${s.fps} fps`);
    check(s.seen >= Math.min(s.totalShown - 12, SECS / 6), `上场节奏：已上场 ${s.seen} / 已挑选 ${s.totalShown}`);
    check(s.skipped < 5, `轮询跳过 ${s.skipped} 次`);
    // 声明已收进 About（polish-city-ux）：右下角不再常驻，About 卡里能读到声明和作者。
    await page.click('#aboutBtn');
    const aboutText = await page.locator('dialog.project-about').textContent().catch(() => '');
    check(await page.isHidden('#disclaimer') && /Captain@mycndota/.test(aboutText) && /Circle/.test(aboutText), '合规声明在 About 卡里可见');
    await page.keyboard.press('Escape');
    check(errs.every((e) => !/404/.test(e)), '没有 404 请求');
    const deadline = (pollRequests[0] ?? observationStart) + 30_000;
    const remaining = deadline - performance.now();
    if (remaining > 0) await page.waitForTimeout(remaining);
    const requestCount = pollRequests.filter(at => at < deadline).length;
    const city = await page.evaluate(() => window.__debug.city());
    // 12-07 起主轮询每 3 秒一轮（eth_blockNumber + 合并 eth_getLogs），跨链查询约每 12 秒一次：
    // 30 秒内最多 11 轮 × 2 + 3 次跨链 = 25 次。
    check(requestCount > 0 && requestCount <= 25, `主网首 30 秒轮询请求 ${requestCount} 次（上限 25）`);
    // 每轮字节随链上繁忙程度变化（12-05 实测平时约 2 KB、忙时约 10 KB），所以按每条日志的字节判定是否多读了数据，每轮只设宽松上限。
    check(city.bytesPerLog > 0 && city.bytesPerLog <= 1024 && city.avgBytes <= 32768,
      `城市总线平均每轮响应 ${Math.round(city.avgBytes)} 字节，每条日志 ${Math.round(city.bytesPerLog)} 字节`);
    check(city.counts['usdc.transfer'] > 0, `城市总线读到 ${city.counts['usdc.transfer']} 笔 USDC 转账`);
    // 详情卡：点第一条动作
    const rows = await page.$$('#rows .row');
    check(rows.length > 0, `动作列表 ${rows.length} 条`);
    if (rows.length) {
      const scoreBefore = (await state(page)).score?.join(':');
      await page.locator('#rows .row').first().click();
      await page.waitForTimeout(3500);
      await page.screenshot({ path: shots + 'visual-close.png' });
      const close = await state(page);
      // 进球时镜头优先切到球门机位（约 2.6 秒），此时选中球员的距离不代表详情镜头，跳过判定并记录原因。
      if (close.score?.join(':') !== scoreBefore) log(`详情镜头判定跳过：等待期间进球 ${scoreBefore} → ${close.score?.join(':')}`);
      else check(close.render.focusDistance !== null && close.render.focusDistance < 19, `详情镜头已拉近：${close.render.focusDistance?.toFixed(2)} 米`);
      await page.waitForSelector('#card:not([hidden])', { timeout: 3000 });
      await page.waitForFunction(() => !/Loading…|读取中/.test(document.querySelector('#card').textContent), null, { timeout: 12000 }).catch(() => {});
      const txt = await page.textContent('#card');
      check(/USDC/.test(txt) && /From/.test(txt) && /To/.test(txt) && /Why: /.test(txt), '详情卡包含金额、From/To、映射原因（英文）');
      check(/\d\.\d{6} USDC \(gas paid/.test(txt), '手续费已读取：' + (txt.match(/Network fee(.{0,30})/)?.[1] ?? ''));
      // 卡片打开时切到中文：卡片按同一笔转账重绘
      await page.click('#langBtn'); await page.waitForTimeout(300);
      const zh = await page.textContent('#card');
      check(/为什么：/.test(zh) && /网络手续费/.test(zh), '切换中文后详情卡即时重绘');
      await page.click('#langBtn'); await page.waitForTimeout(200);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: shots + 'main-card.png' });
      await page.keyboard.press('Escape');
      check(await page.isHidden('#card'), 'Esc 关闭详情卡');
    }
    // TV 模式
    await page.keyboard.press('t');
    await page.waitForTimeout(800);
    check(await page.isHidden('#feed') && await page.isVisible('#board') && await page.isHidden('#aboutBtn'), 'TV 模式只留比分牌');
    await page.screenshot({ path: shots + 'main-tv.png' });
    check(errs.length === 0, '无页面错误' + (errs.length ? '：' + errs.slice(0, 3).join(' | ') : ''));
    await page.close();
  }
  // ---- 1b. 进球流程（注入构造的转账：12 笔队内传球 + 1 脚哈希末位为 0 的大额射门） ----
  {
    const { page, errs } = await open(BASE + '?capture', { width: 1440, height: 810 }, { emptyFeed: true });
    await page.waitForFunction(() => !!window.__debug && window.__debug.state().phase === 'play');
    const a = (t) => '0x' + '7'.repeat(39) + t; // 末位 1/3 为青队
    const evs = Array.from({ length: 12 }, (_, i) => ({ from: a(i % 2 ? '1' : '3'), to: a(i % 2 ? '3' : '1'), amount: 1 + i, hash: '0x' + 'e'.repeat(63) + 'f' }));
    evs.push({ from: a('1'), to: a('3'), amount: 9e9, hash: '0x' + 'e'.repeat(63) + '0' });
    const before = (await state(page)).score;
    // 队列最多 12 笔；固定等 200ms 不能保证已有动作完成，也不能保证预热上场。
    // 逐笔等待实际处理完毕，确保 12 笔都进入射门历史后才注入第 13 笔。
    for (const ev of evs.slice(0, 12)) {
      const seen = (await state(page)).seen;
      await page.evaluate(e => window.__debug.inject([e]), ev);
      await page.waitForFunction(n => {
        const s = window.__debug.state(); return s.seen === n + 1 && s.queue === 0 && !s.anim;
      }, seen, { timeout: 15000 });
    }
    await page.evaluate(e => window.__debug.inject([e]), evs[12]);
    let goalSeen = false, celebrateSeen = false;
    for (let i = 0; i < 60 && !goalSeen; i++) { await page.waitForTimeout(500); const s = await state(page); if (s.phase === 'celebrate') celebrateSeen = true; if (s.score[0] > before[0]) goalSeen = true; }
    await page.waitForTimeout(700);
    await page.screenshot({ path: shots + 'goal.png' });
    const s1 = await state(page);
    check(goalSeen, `进球计分：${JSON.stringify(before)} → ${JSON.stringify(s1.score)}`);
    check(celebrateSeen || s1.phase === 'celebrate', '进入庆祝阶段');
    await page.waitForTimeout(5000);
    const s2 = await state(page);
    // 开球后真实转账会立刻继续上场并改变持球人，所以检查"最近一次开球的球队"而不是当前持球人
    check(s2.phase === 'play' && s2.lastKickoff === 1, `庆祝后由失球方（橙队）中圈开球：lastKickoff=${s2.lastKickoff}`);
    check(errs.length === 0, '进球流程无页面错误');
    await page.close();
  }
  // ---- 1c. 双语、声音、标识位（临时放一个测试用的合作方占位图到 dist/brand，测完删除） ----
  {
    mkdirSync(root + 'dist/brand', { recursive: true });
    writeFileSync(root + 'dist/brand/partner.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#888"/></svg>');
    const siteOrig = (await import('node:fs')).readFileSync(root + 'dist/site.json', 'utf8');
    writeFileSync(root + 'dist/site.json', JSON.stringify({ ...JSON.parse(siteOrig), partnerLogo: 'brand/partner.svg' }));
    const { page, errs } = await open(BASE + '?capture', { width: 1440, height: 810 });
    await page.waitForTimeout(4000);
    const s0 = await state(page);
    check(s0.lang === 'en' && (await page.getAttribute('html', 'lang')) === 'en' && /Teal/.test(await page.textContent('#board')), '默认英文');
    check(s0.badge.partner === 'brand/partner.svg' && await page.isVisible('#partnerImg') && !await page.isVisible('#discPartner'), '合作方标识显示，声明收进简介');
    check(s0.tifo.partner, '合作方标识进入远端看台拼图');
    // 默认开声：浏览器允许就直接出声，否则音频上下文挂起等首次交互，并显示提示
    const hintShown = await page.isVisible('#soundHint');
    check(s0.audio.enabled && (s0.audio.running || (s0.audio.ctx === 'suspended' && hintShown)), `默认开声（未交互时挂起并提示）：${JSON.stringify(s0.audio)} 提示=${hintShown}`);
    check(await page.isVisible('#inspo') && /Circle × Chelsea FC/.test(await page.textContent('#inspo')) && /chelseafc\.com/.test(await page.getAttribute('#inspo', 'href')), '合作灵感说明可见并链接到官方公告');
    const before = s0.score.join(':'), beforeMatch = s0.match;
    await page.click('#langBtn'); await page.waitForTimeout(400);
    const s1 = await state(page);
    check(s1.lang === 'zh' && /青队/.test(await page.textContent('#board')) && /场次/.test(await page.textContent('#mstats')) && /实时|连接/.test(await page.textContent('#live')), '切换为中文');
    check(s1.score.join(':') === before && s1.match === beforeMatch, `切换语言不重置比赛：${before} → ${s1.score.join(':')}`);
    // 偏好默认开启：首次任意点击（这里是语言按钮）后自动开声
    await page.waitForTimeout(3500);
    const s2 = await state(page);
    log('声音', s2.audio);
    check(s2.audio.running && s2.audio.ctx === 'running', '首次交互后音频自动运行');
    check(s2.audio.bgm === 'file' && s2.audio.playing && !!s2.audio.track, `播放内置球场经典歌单：${s2.audio.track}`);
    check(/♪/.test(await page.textContent('#nowPlaying')), '显示正在播放的曲名');
    await page.click('#nowPlaying'); await page.waitForTimeout(1500);
    const s2b = await state(page);
    check(s2b.audio.track !== s2.audio.track && s2b.audio.playing, `点曲名切下一首：${s2b.audio.track}`);
    check(s2.audio.rms > 0.002, `有输出电平 rms=${s2.audio.rms}`);
    check(await page.isHidden('#soundHint'), '开声后提示消失');
    await page.click('#soundBtn'); await page.waitForTimeout(800);
    check((await state(page)).audio.running === false, '声音按钮可关闭声音');
    await page.click('#soundBtn'); await page.waitForTimeout(800);
    check((await state(page)).audio.running === true, '声音按钮可重新开启');
    await page.click('#musicBtn'); await page.waitForTimeout(300);
    check((await state(page)).audio.music === false, '音乐可单独关闭');
    await page.screenshot({ path: shots + 'lang-zh.png' });
    check(errs.length === 0, '双语/声音无页面错误' + (errs.length ? '：' + errs.slice(0, 3).join(' | ') : ''));
    await page.close();
    rmSync(root + 'dist/brand', { recursive: true, force: true }); writeFileSync(root + 'dist/site.json', siteOrig);
  }
  }
  let homeCheckAddr;
  // ---- 1d. 查地址与传球网络图（主网真实地址：取最近 300 个区块里往来最多的地址） ----
  if (LIGHT && !LOOKUP_ONLY) log('轻量模式：跳过 1d 查地址（大范围历史扫描）');
  else {
    log(LOOKUP_ONLY ? '1d 查地址与传球网络图（离线模拟）' : '1d 查地址与传球网络图');
    const lookupShot = (page, name) => LOOKUP_ONLY ? undefined : page.screenshot({ path: shots + name });
    const freq = lookupMock?.freq ?? new Map();
    if (!LOOKUP_ONLY) {
      const call = async (method, params) => (await (await fetch(mainnetOrigin, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json()).result;
      const head = parseInt(await call('eth_blockNumber', []), 16);
      const logs = await call('eth_getLogs', [{ address: USDC, topics: [TRANSFER_TOPIC], fromBlock: '0x' + (head - 300).toString(16), toBlock: '0x' + head.toString(16) }]) || [];
      for (const l of logs) for (const tp of [l.topics[1], l.topics[2]]) { const a = '0x' + tp.slice(26); if (!/^0x0{40}$/.test(a)) freq.set(a, (freq.get(a) || 0) + 1); }
    }
    const addr = [...freq].sort((a, b) => b[1] - a[1])[0]?.[0];
    log('查地址测试地址', addr, '近 300 块出现', freq.get(addr), '次');
    if (!addr) throw new Error('主网近期日志未找到活跃地址');
    // 导航前监听：比赛不带地址 topic 的轮询不计入查询请求。
    const pad = addr.slice(2).padStart(64, '0'), dataRequests = [], nativeLogs = [];
    let scanReqs = 0, firstRequests = null;
    const onRequest = r => {
      const url = new URL(r.url());
      if (url.pathname === '/api/transfers') {
        scanReqs++; dataRequests.push({ type: 'index', dir: url.searchParams.get('dir'), limit: url.searchParams.get('limit') }); return;
      }
      let body; try { body = r.postDataJSON(); } catch { return; }
      if (!body || Array.isArray(body)) return;
      const filter = body.params?.[0], addressed = body.method === 'eth_getLogs' && (filter?.topics?.length ?? 0) > 1;
      if (addressed || ['eth_getBalance', 'eth_getTransactionCount'].includes(body.method)) scanReqs++;
      if (addressed && JSON.stringify(filter.topics).toLowerCase().includes(pad)) dataRequests.push({ type: 'logs' });
      if (addressed && filter.address === '0xfffffffffffffffffffffffffffffffffffffffe') nativeLogs.push(filter);
    };
    const { page, errs } = await open(BASE + `?addr=${addr}&capture`, { width: 1440, height: 900 }, {
      onRequest, onFirstLookup: () => { firstRequests = [...dataRequests]; },
      init: () => {
        const observer = new MutationObserver(() => {
          if (!window.__lookupFirst && document.querySelector('#lookup .pass-node')) {
            window.__lookupFirst = window.__debug.lookup(); window.__recordLookupFirst(window.__lookupFirst); observer.disconnect();
          }
        });
        observer.observe(document, { subtree: true, childList: true });
      },
    });
    const L = () => page.evaluate(() => window.__debug.lookup());
    await page.waitForFunction(() => window.__lookupFirst, null, { timeout: 45000 });
    const first = await page.evaluate(() => window.__lookupFirst);
    check(first.open && first.addr === addr && first.nodes >= 2 && first.scan.source === 'index', '深链索引第一屏出图');
    check(first.expanded && new URL(page.url()).searchParams.get('view') === 'full'
      && await page.evaluate(() => window.__debug.place().current === 'stadium'), '仅带 addr 的深链默认展开，进入体育场并同步 view=full');
    for (let i = 0; i < 20 && firstRequests == null; i++) await page.waitForTimeout(50);
    check(firstRequests?.[0]?.type === 'index' && firstRequests?.[0]?.dir === 'out' && firstRequests?.[1]?.type === 'index' && firstRequests?.[1]?.dir === 'in'
      && firstRequests.slice(0, 2).every(r => r.limit === '500')
      && firstRequests.every(r => r.type !== 'logs'), '前两个数据请求为索引 out/in 首页，各取 500 笔，首屏无该地址 getLogs');
    check(first.scan.quota != null && await page.textContent('#lookup .lookup-source') === 'Source: Index', '索引来源可见，共享额度仅在调试状态');
    if (LOOKUP_ONLY) {
      await page.waitForFunction(() => window.__debug.lookup().scan.status === 'confirm');
      check(dataRequests.length === 2 && await page.isVisible('#lookup [data-action="confirm"]'), '活跃地址首批只读两页并显示加载更早');
      const checkFirstScreen = async (screen, width, height) => {
        await screen.waitForSelector('#lookup .pass-node');
        const visible = await screen.evaluate(() => {
          const graph = document.querySelector('#lookup .pass-map').getBoundingClientRect();
          const summary = document.querySelector('#lookup .lookup-summary dl').getBoundingClientRect();
          const details = document.querySelector('#lookup .lookup-details').getBoundingClientRect();
          const panel = document.querySelector('#lookup').getBoundingClientRect();
          return graph.width > 0 && graph.height > 0 && summary.width > 0 && summary.height > 0
            && graph.left >= panel.left && graph.right <= summary.left && graph.top >= panel.top && graph.bottom <= panel.bottom
            && summary.top >= details.top && summary.bottom <= details.bottom && summary.right <= details.right
            && panel.top >= 0 && panel.bottom <= innerHeight && panel.right <= innerWidth;
        });
        check(visible, `${width}×${height} 首屏图谱和汇总完整显示且不重叠`);
      };
      await checkFirstScreen(page, 1440, 900);
      if (process.env.E2E_LOOKUP_SCREENSHOT) await page.screenshot({ path: process.env.E2E_LOOKUP_SCREENSHOT });
      const compact = await open(BASE + `?addr=${addr}&capture&lang=zh`, { width: 1280, height: 800 });
      await checkFirstScreen(compact.page, 1280, 800);
      await compact.page.click('#lookup [data-action="full-view"]');
      check(!new URL(compact.page.url()).searchParams.has('view'), '收起后从网址去掉 view');
      await compact.page.reload();
      await compact.page.waitForSelector('#lookup .pass-node');
      check(new URL(compact.page.url()).searchParams.get('view') === 'full', '收起后刷新恢复默认展开');
      check(compact.errs.length === 0, '1280×800 查地址无页面错误 ' + compact.errs.join(' | '));
      await compact.page.close();
      await page.bringToFront();
    }
    await page.waitForFunction(() => window.__debug.state().rpcOk, null, { timeout: 20000 });
    await page.evaluate(() => {
      window.__lookupRpcSamples = [];
      window.__lookupRpcTimer = setInterval(() => window.__lookupRpcSamples.push(window.__debug.state().rpcOk), 500);
    });
    // 从实时轮询对手方中寻找两方向第一页即可读完的普通地址。
    let small;
    for (const [candidate] of [...freq].sort((a, b) => a[1] - b[1]).slice(0, 20)) {
      const pages = [];
      for (const dir of ['out', 'in']) {
        if (lookupMock) { pages.push(lookupMock.page(candidate, dir, null, '500')); continue; }
        const response = await fetch(BASE + `api/transfers?addr=${candidate}&dir=${dir}&limit=500`);
        if (!response.ok) throw new Error('普通地址探测索引不可用');
        pages.push(await response.json());
      }
      const rows = pages.flatMap(p => p.items), blocks = rows.map(r => r.block);
      const middle = Math.floor((Math.min(...blocks) + Math.max(...blocks)) / 2);
      const parties = new Set(rows.map(r => r.from === candidate ? r.to : r.from));
      const earlyParties = new Set(rows.filter(r => r.block <= middle).map(r => r.from === candidate ? r.to : r.from));
      if (candidate !== addr && pages.every(p => !p.cursor) && rows.length > 1 && parties.size <= 79 && earlyParties.size < parties.size
        && rows.filter(r => r.block <= middle).length < Math.min(50, rows.length)) { small = candidate; break; }
    }
    if (!small) throw new Error('未找到两页即可读完、在中间时刻有新对手方出现的普通地址');
    homeCheckAddr = small;
    await page.evaluate(a => window.__debug.openLookup(a), small);
    await page.waitForFunction(() => window.__debug.lookup().scan?.status === 'done' && window.__debug.lookup().scan?.source === 'index', null, { timeout: 45000 });
    await page.click('#langBtn');
    check(/已读到最早一笔/.test(await page.textContent('#lookup .lookup-scan-status')), '普通地址索引读完显示首笔转账完成文案');
    const zhDate = /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/;
    check(zhDate.test(await page.locator('#lookup .ledger-time').first().textContent()), '中文明细的日期时间显示到秒');
    check(zhDate.test(await page.locator('#lookup .timeline-readout').textContent()), '中文时间轴的截至时间显示到秒');
    await page.click('#langBtn');
    // 明细完整性、详情来源、本地排序/筛选、CSV 全部筛选行与展开分层。
    await page.waitForTimeout(1800);
    const ledgerRows = page.locator('#lookup [data-ledger-row]');
    const allCount = (await L()).scan.transfers;
    check(await ledgerRows.count() === Math.min(50, allCount), `普通地址明细首屏 ${await ledgerRows.count()} / 已读 ${allCount}`);
    const hashLink = page.locator('#lookup a[data-ledger-hash]').first();
    const hash = await ledgerRows.first().getAttribute('data-hash');
    check(await hashLink.getAttribute('href') === NETS.mainnet.tx + hash
      && await hashLink.getAttribute('target') === '_blank'
      && await hashLink.getAttribute('rel') === 'noopener noreferrer', '明细哈希在新标签打开对应交易');

    const allPagination = await page.locator('#lookup .ledger-pages span').textContent();
    check(allPagination.includes(`· ${allCount} transfers`) && allPagination.startsWith(`Page 1/${Math.max(1, Math.ceil(allCount / 50))}`), '明细总笔数与分页数覆盖全部已读转账');
    // 时间轴只使用已读数据：两种布局下都比较同一个早期节点的 SVG 坐标。
    await page.waitForSelector('#lookup .timeline-slider');
    const slider = page.locator('#lookup .timeline-slider');
    const bounds = await slider.evaluate(e => ({ min: Number(e.min), max: Number(e.max) }));
    const middle = Math.floor((bounds.min + bounds.max) / 2), timelineRequests = scanReqs;
    const visibleNodes = () => page.locator('#lookup .pass-node[aria-hidden="false"]').count();
    const fullNodes = await visibleNodes();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const layout of ['pitch', 'graph']) {
      await page.click(`#lookup [data-layout="${layout}"]`);
      const positions = await page.locator('#lookup .pass-node').evaluateAll(ns => Object.fromEntries(ns.map(n => [n.dataset.node, n.getAttribute('transform')])));
      await slider.evaluate((e, value) => { e.value = String(value); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, middle);
      check(await visibleNodes() < fullNodes, `${layout}：中间时刻可见节点减少`);
      const kept = page.locator('#lookup .pass-node[aria-hidden="false"]').last();
      const id = await kept.getAttribute('data-node');
      check(await kept.getAttribute('transform') === positions[id], `${layout}：拖动前后同一节点位置不变`);
      if (layout === 'pitch') await page.click('#lookup [data-action="timeline-latest"]');
    }
    check(await ledgerRows.count() < Math.min(50, allCount) && await page.locator('#lookup .ledger-follow').count() === 1, '时间轴截止减少明细行并显示跟随标签');
    check(new URL(page.url()).searchParams.get('at') === String(middle), '滑块 change 写入 at');
    await slider.scrollIntoViewIfNeeded();
    await lookupShot(page, 'lookup-timeline.png');
    const deepAt = await open(BASE + `?addr=${small}&at=${middle}&capture`, { width: 1440, height: 900 });
    await deepAt.page.waitForFunction(block => window.__debug?.lookup().timeline?.block === block && window.__debug.lookup().ledger.maxBlock === block, middle, { timeout: 45000 });
    check(new URL(deepAt.page.url()).searchParams.get('at') === String(middle), 'at 深链恢复截止图与明细');
    await deepAt.page.close();
    await page.bringToFront();
    await page.click('#lookup [data-action="timeline-speed"]');
    await page.click('#lookup [data-action="timeline-speed"]');
    await page.click('#lookup [data-action="timeline-play"]');
    const playingUrl = page.url(); await page.waitForTimeout(300);
    check(page.url() === playingUrl, '播放过程中不写网址');
    await page.waitForFunction(() => { const t = window.__debug.lookup().timeline; return !t.playing && t.latest; }, null, { timeout: 10000 });
    check(await visibleNodes() === fullNodes && !(await L()).ledger.maxBlock && !new URL(page.url()).searchParams.has('at'), '播放到最新自动停止、恢复节点和明细、清除 at');
    check(scanReqs === timelineRequests, '拖动、布局切换和播放没有新增查询请求');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await ledgerRows.first().press('Enter');
    check(await page.isVisible('#card') && await page.locator('#card .card-type').count() === 1
      && await page.locator('#card .card-direction').count() === 1 && /estimated by block/.test(await page.textContent('#card .when')), '明细 Enter 打开详情，显示类型、方向与约估时间');
    await page.keyboard.press('Escape');
    const beforeLocal = scanReqs;
    await page.click('#lookup [data-sort="amount"]');
    const amounts = await ledgerRows.locator('.ledger-amount').allTextContents();
    check(amounts.every((v, i) => i === 0 || Number(amounts[i - 1].replaceAll(',', '')) >= Number(v.replaceAll(',', ''))), '金额降序排序');
    await page.click('#lookup [data-dir="in"]');
    check((await ledgerRows.locator('.ledger-dir').allTextContents()).every(v => v === 'Received'), '方向筛选只显示转入');
    const filteredCount = Number((await page.locator('#lookup .ledger-pages span').textContent()).match(/· (\d+) transfers/)[1]);
    const downloadPromise = page.waitForEvent('download');
    await page.click('#lookup [data-action="export"]');
    const download = await downloadPromise, stream = await download.createReadStream(), chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const csvBytes = Buffer.concat(chunks), csv = csvBytes.toString('utf8');
    check(csvBytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), 'CSV UTF-8 带 BOM');
    check(csv.trimEnd().split('\r\n').length - 1 === filteredCount, `CSV 导出全部筛选结果 ${filteredCount} 行`);
    check(new RegExp(`^arc-address-${small.slice(0, 6)}${small.slice(-4)}-\\d{8}\\.csv$`).test(download.suggestedFilename()), 'CSV 文件名含短地址与日期');
    check(scanReqs === beforeLocal, '排序、筛选与导出零查询请求');
    await page.click('#lookup [data-dir="all"]');
    await page.locator('#lookup .pass-edge').first().press('Enter');
    check(!!(await L()).ledger.party && await page.locator('#lookup [data-action="clear-party"]').count() === 1, '点击边设置可清除的对手方筛选');
    await page.locator('#lookup .lookup-transfer').first().press('Space');
    check(await page.isVisible('#card'), '边列表 Space 打开逐笔详情'); await page.keyboard.press('Escape');
    await page.click('#lookup [data-action="clear-party"]');
    await page.click('#lookup [data-sort="time"]');
    const expandedBox = await page.locator('#lookup').boundingBox();
    check(expandedBox.width > 1440 * 0.8 && new URL(page.url()).searchParams.get('view') === 'full', '展开面板超过视口八成并同步 view=full');
    await lookupShot(page, 'lookup-expanded.png');
    await ledgerRows.first().press('Enter');
    check(await page.locator('#card').evaluate(e => Number(getComputedStyle(e).zIndex)) > await page.locator('#lookup').evaluate(e => Number(getComputedStyle(e).zIndex)), '详情卡高于展开面板');
    await page.keyboard.press('Escape'); check(await page.isHidden('#card') && (await L()).expanded, 'Esc 第一层只关详情卡');
    await page.keyboard.press('Escape'); check(!(await L()).expanded && (await L()).open, 'Esc 第二层收起展开视图');
    await page.keyboard.press('Escape'); check(!(await L()).open && !new URL(page.url()).searchParams.has('addr') && !new URL(page.url()).searchParams.has('view'), 'Esc 第三层关闭面板并清理网址');
    const deep = await open(BASE + `?addr=${small}&view=full&capture`, { width: 1440, height: 900 });
    await deep.page.waitForFunction(() => window.__debug?.lookup().expanded, null, { timeout: 20000 });
    check(await deep.page.locator('#lookup').evaluate(e => e.getBoundingClientRect().width > innerWidth * 0.8), '展开深链直接恢复展开布局');
    await deep.page.close();
    await page.bringToFront();
    await page.click('#lookupBtn');
    check((await L()).expanded, '工具栏查地址按钮默认展开');
    const addressInput = page.locator('#lookup .lookup-form input');
    await addressInput.fill(addr); await addressInput.press('Enter');
    check((await L()).addr === addr && new URL(page.url()).searchParams.get('view') === 'full', '工具栏入口提交地址后同步 view=full');
    await page.click('#lookup [data-action="full-view"]');
    await page.click('#lookup .lookup-close');
    await page.keyboard.press('/');
    await addressInput.waitFor();
    await addressInput.fill(small); await addressInput.press('Enter');
    await page.waitForFunction(addr => window.__debug.lookup().addr === addr, small);
    check(!(await L()).expanded && !new URL(page.url()).searchParams.has('view'), '手动收起后用快捷键再查另一个地址保持抽屉');
    await page.click('#lookup [data-action="full-view"]');
    await page.click('#lookup .lookup-close');
    await page.keyboard.press('/');
    await addressInput.waitFor();
    check((await L()).expanded && new URL(page.url()).searchParams.get('view') === 'full', '手动再展开后快捷键再次开查默认展开');
    await page.waitForFunction(() => window.__debug.lookup().scan?.status === 'done');
    await ledgerRows.first().press('Enter');
    const graphFromCard = page.locator('#card [data-lookup]').first();
    const graphAddress = await graphFromCard.getAttribute('data-lookup');
    await graphFromCard.click();
    check((await L()).addr === graphAddress && (await L()).expanded && new URL(page.url()).searchParams.get('view') === 'full', '详情卡图谱入口默认展开并同步 view=full');
    await page.keyboard.press('Escape');
    await page.click('#lookup [data-action="full-view"]');
    await page.click('#lookup .lookup-close');
    await page.evaluate(a => window.__debug.openLookup(a), small);
    await page.waitForFunction(() => window.__debug.lookup().scan?.status === 'done', null, { timeout: 45000 });
    // 构造注入只经过 picked；索引完成后没有后台查询，避免网络计数受历史翻页影响。
    await page.waitForTimeout(1800);
    const sentCount = () => page.locator('#lookup .lookup-summary dd').first().textContent().then(v => Number(v.match(/[\d,]+/)[0].replaceAll(',', '')));
    const sentBefore = await sentCount(), requestsBeforeAppend = scanReqs;
    const injectedHash = '0x' + 'e'.repeat(63) + '7';
    await page.evaluate(({ from, to, hash }) => window.__debug.inject([{ from, to, hash, amount: 1.234567, block: Math.max(window.__debug.state().lastBlock, window.__debug.lookup().scan.head ?? 0) + 1, idx: 2147483647 }]), { from: small, to: '0x' + '7'.repeat(40), hash: injectedHash });
    await page.waitForFunction(n => Number(document.querySelector('#lookup .lookup-summary dd').textContent.match(/[\d,]+/)[0].replaceAll(',', '')) === n + 1, sentBefore, { timeout: 2500 });
    check(await sentCount() === sentBefore + 1, '实时追加汇总转出笔数 +1');
    check(await page.locator('#lookup .lookup-recent li').first().getAttribute('class') === 'lookup-new'
      && await page.locator('#lookup .lookup-recent li').first().locator('.ledger-row').getAttribute('data-hash') === injectedHash, '追加条目位于列表顶部并高亮');
    check(scanReqs === requestsBeforeAppend, '实时追加没有新的查询网络请求');
    await page.waitForTimeout(3100); check(await page.locator('#lookup .lookup-new').count() === 0, '追加高亮三秒后清除');
    // 新地址首页返回 429，验证真实公共 RPC 后备读系统日志并推进。
    const fallbackAddr = [...freq].sort((a, b) => b[1] - a[1]).find(([a]) => a !== addr && a !== small)?.[0];
    if (!fallbackAddr) throw new Error('未找到未查询的降级测试地址');
    await page.route('**/api/transfers?**', route => route.fulfill({ status: 429, json: { error: 'quota', scope: 'global' } }));
    await page.evaluate(a => window.__debug.openLookup(a), fallbackAddr);
    await page.waitForFunction(() => window.__debug.lookup().scan?.source === 'rpc' && window.__debug.lookup().scan?.segments >= 1, null, { timeout: 45000 });
    check(/switching to public RPC/.test(await page.textContent('#lookup .lookup-fallback')), '429 降级提示出现');
    check(nativeLogs.length >= 2, 'RPC 后备 eth_getLogs 指向 0xffff…fffe 并推进');
    let s = await L();
    check(s.nodes >= 2 && s.nodes <= 80 && await page.isVisible('#lookup .pass-map'), '降级保留网络图');
    check(/Teal|Orange/.test(await page.textContent('#lookup .lookup-seat')), '显示队伍和位置');
    check(await page.isVisible('#lookup .lookup-disclaimer'), '面板声明可见');
    await lookupShot(page, 'lookup-scan.png');
    // 首次定位完成后验证暂停；近期地址已完成时改扫创世，保证仍有工作可暂停。
    await page.waitForFunction(() => ['scanning', 'confirm', 'done'].includes(window.__debug.lookup().scan?.status), null, { timeout: 90000 });
    if ((await L()).scan.status === 'done') await page.click('#lookup [data-action="genesis"]');
    // 停在确认处时没有暂停按钮，先加载更早让扫描继续。
    if ((await L()).scan.status === 'confirm') await page.click('#lookup [data-action="confirm"]');
    await page.click('#lookup [data-action="pause"]'); await page.waitForTimeout(1500);
    const pausedRequests = scanReqs; await page.waitForTimeout(3000);
    check((await L()).scan.status === 'paused' && scanReqs === pausedRequests, '手动暂停后三秒零查询请求');
    await page.click('#lookup [data-action="resume"]');
    await page.waitForFunction(() => window.__debug.lookup().scan.status !== 'paused');
    for (let i = 0; i < 40 && scanReqs === pausedRequests; i++) await page.waitForTimeout(250);
    check(scanReqs > pausedRequests, '继续后扫描请求恢复');
    await page.click('#lookup .lookup-close'); await page.waitForTimeout(1500);
    const closedRequests = scanReqs, checkpoint = await L(); await page.waitForTimeout(3000);
    check(scanReqs === closedRequests, '关闭面板后三秒零查询请求');
    await page.evaluate(a => window.__debug.openLookup(a), fallbackAddr); s = await L();
    check(s.scan.requests >= checkpoint.scan.requests && s.scan.segments >= checkpoint.scan.segments, '同地址重开保留请求数与已读段');
    // 球场布局
    await page.click('#lookup [data-layout="pitch"]'); await page.waitForTimeout(2500);
    s = await L();
    check(s.layout === 'pitch' && await page.isVisible('#lookup .pass-pitch'), '切换到球场布局');
    await lookupShot(page, 'lookup-pitch.png');
    await page.click('#lookup [data-layout="graph"]'); await page.waitForTimeout(1500);
    // 暂停背景扫描后切语言，验证语言切换本身不请求，也不重置布局。
    if ((await L()).scan.status === 'done') await page.click('#lookup [data-action="genesis"]');
    await page.click('#lookup [data-action="pause"]'); await page.waitForTimeout(1000);
    const before = scanReqs;
    await page.click('#langBtn'); await page.waitForTimeout(500);
    check(/传球网络图/.test(await page.textContent('#lookup')) && scanReqs === before, '切换中文：面板重绘且不重新请求');
    await page.click('#langBtn'); await page.waitForTimeout(300);
    // 展开邻居：点一个非中心、非“其他”的节点
    const nb = page.locator(`#lookup .pass-node:not([data-node="${fallbackAddr}"]):not([data-node="other"]):not([data-node="0x0000000000000000000000000000000000000000"])`).first();
    if (await nb.count()) {
      const nid = await nb.getAttribute('data-node'), n0 = s.nodes;
      await nb.click(); await page.waitForSelector('#lookup [data-action="expand"]', { timeout: 3000 });
      await page.click('#lookup [data-action="expand"]');
      await page.waitForFunction(() => document.querySelector('#lookup [data-action="expand"]')?.getAttribute('data-expanded') === 'true', null, { timeout: 45000 });
      s = await L();
      check(s.status === 'ready' && s.nodes >= n0 && s.nodes <= 80, `展开邻居 ${nid.slice(0, 10)}：节点 ${n0} → ${s.nodes}`);
      await lookupShot(page, 'lookup-expand.png');
    }
    // 非法输入不发请求
    const reqBefore = scanReqs;
    await page.fill('#lookup .lookup-form input', '0x123'); await page.press('#lookup .lookup-form input', 'Enter'); await page.waitForTimeout(300);
    check((await L()).status === 'invalid' && scanReqs === reqBefore, '非法地址提示且不发请求');
    // Esc 关闭并去掉 addr 参数
    await page.locator('#lookup .lookup-form input').blur(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    check(await page.isHidden('#lookup') && !/addr=/.test(page.url()), 'Esc 关闭面板并去掉 addr 参数');
    // 从详情卡打开图谱
    const rows = await page.$$('#rows .row');
    if (rows.length) {
      await rows[0].click(); await page.waitForSelector('#card:not([hidden])', { timeout: 3000 });
      await page.locator('#card [data-lookup]').first().click();
      await page.waitForTimeout(300);
      const s2 = await L();
      check(s2.open && /addr=0x/.test(page.url()), '详情卡"图谱"按钮打开面板');
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      check(await page.isHidden('#card') && await page.isVisible('#lookup'), 'Esc 先关详情卡，面板保留');
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    }
    // TV 模式隐藏面板并自动暂停；退出仅恢复自动暂停。
    await page.evaluate(a => window.__debug.openLookup(a), fallbackAddr);
    if ((await L()).scan.status === 'done') await page.click('#lookup [data-action="genesis"]');
    if ((await L()).scan.status === 'paused') await page.click('#lookup [data-action="resume"]');
    await page.keyboard.press('t'); await page.waitForTimeout(1000);
    const tvRequests = scanReqs;
    await page.waitForTimeout(3000);
    check(await page.isHidden('#lookupBtn') && await page.isHidden('#lookup') && scanReqs === tvRequests, 'TV 模式隐藏入口并暂停扫描');
    await page.keyboard.press('t'); await page.waitForTimeout(1000);
    check((await L()).scan.status !== 'paused', '退出 TV 恢复自动暂停的扫描');
    await page.click('#lookup [data-action="pause"]');
    await page.keyboard.press('t'); await page.keyboard.press('t');
    check((await L()).scan.status === 'paused', '退出 TV 不恢复手动暂停');
    const rpcSamples = await page.evaluate(() => { clearInterval(window.__lookupRpcTimer); return window.__lookupRpcSamples; });
    check(rpcSamples.length > 0 && rpcSamples.every(Boolean), `扫描期间比赛 RPC 每 500ms 采样均正常：${rpcSamples.length} 次`);
    // 公共 RPC 偶发限流时浏览器会自动记录一条 429 资源错误；扫描器会退避重试，比赛 rpcOk 已单独验证，这里只计数不算失败
    const limited = errs.filter((m) => /status of 429/.test(m)), realErrs = errs.filter((m) => !/status of 429/.test(m));
    if (limited.length) log(`  （扫描期间遇到 ${limited.length} 次 429 限流，已由退避处理）`);
    check(realErrs.length === 0, '查地址流程无页面错误' + (realErrs.length ? '：' + realErrs.slice(0, 3).join(' | ') : ''));
    await page.close();
    // 手机竖屏
    const m = await open(BASE + `?addr=${small}&view=full&capture&lang=zh`, { width: 390, height: 844 });
    await m.page.waitForFunction(() => window.__debug.lookup().scan?.segments >= 1, null, { timeout: 45000 });
    await m.page.waitForTimeout(2500);
    const lay = await m.page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, w: innerWidth, panel: document.getElementById('lookup').getBoundingClientRect().width }));
    check(lay.scrollW <= lay.w && lay.panel >= lay.w - 2, `手机面板铺满且无横向滚动：${JSON.stringify(lay)}`);
    check(await m.page.locator('#lookup [data-action="full-view"]').isHidden() && !(await m.page.evaluate(() => window.__debug.lookup().expanded)), '手机无展开按钮且不进入展开状态');
    check(await m.page.locator('#lookup').evaluate(e => e.scrollWidth <= e.clientWidth), '手机明细容器无横向滚动');
    check(await m.page.locator('#lookup .lookup-timeline').evaluate(e => e.scrollWidth <= e.clientWidth), '手机时间轴按钮图标化且无横向滚动');
    await m.page.locator('#lookup .lookup-recent').scrollIntoViewIfNeeded();
    await lookupShot(m.page, 'lookup-ledger-mobile.png');
    check(m.errs.filter(e => !/status of 429/.test(e)).length === 0, '手机查地址无页面错误' + (m.errs.length ? '：' + m.errs.slice(0, 3).join(' | ') : ''));
    await m.page.close();
  }
  if (!LOOKUP_ONLY) {
  // ---- 1e. 终场战报（真实主网页面，不拦截 RPC） ----
  if (LIGHT) log('轻量模式：跳过 1e 终场战报');
  else {
    const { page, errs } = await open(BASE + '?capture&lang=en', { width: 1440, height: 810 });
    const requests = [];
    page.on('request', r => {
      if (r.method() !== 'POST') return;
      try {
        const body = r.postDataJSON();
        for (const call of Array.isArray(body) ? body : [body]) if (call?.method) requests.push({ at: Date.now(), method: call.method, params: call.params });
      } catch { /* 非 JSON 请求不是 RPC。 */ }
    });
    await page.waitForFunction(() => window.__debug?.state().rpcOk && window.__debug.state().seen > 0, null, { timeout: 30000 });
    check(await page.isDisabled('#reportBtn'), '首次终场前战报按钮禁用');
    // 保留终场前两秒的正常轮询作为基线，终场后再观察两秒。
    await page.waitForTimeout(2000);
    const beforeRequests = requests.length, endedAt = Date.now();
    await page.evaluate(() => window.__debug.endMatch());
    await page.waitForFunction(() => window.__debug.reports().length === 1);
    await page.waitForTimeout(2000);
    const terminal = await page.evaluate(() => ({ report: window.__debug.reports()[0], state: window.__debug.state() }));
    check(terminal.state.phase === 'fulltime' && terminal.report.match === terminal.state.match && terminal.report.score.join(':') === terminal.state.score.join(':'), '终场快照场次和比分与终场状态一致');
    const windowRequests = requests.filter(r => r.at >= endedAt - 2000 && r.at <= endedAt + 2000);
    const filtered = r => r.method === 'eth_getLogs' && (r.params?.[0]?.topics?.slice(1).some(x => x != null) ?? false);
    const extra = windowRequests.filter(r => !['eth_blockNumber', 'eth_getLogs'].includes(r.method) || filtered(r));
    log('战报 RPC', { before: beforeRequests, after: requests.length, window: windowRequests.length, methods: windowRequests.map(r => r.method) });
    check(extra.length === 0 && windowRequests.filter(filtered).length === 0, '终场前后两秒只有正常轮询，无地址过滤或额外 RPC 类型');
    check(await page.isEnabled('#reportBtn'), '终场后战报按钮可用');
    await page.click('#reportBtn');
    await page.waitForFunction(() => {
      const img = document.querySelector('#report img'); return !document.getElementById('report').hidden && img.naturalWidth === 1200 && img.naturalHeight === 675;
    });
    const matchNumber = terminal.report.match;
    check(await page.isVisible('#report'), '战报弹窗可见，图片为 1200×675');
    check(await page.getAttribute('#reportDownload', 'download') === `arc-night-match-${matchNumber}.png`, '下载文件名包含终场场次');
    // 记录 window.open 参数，避免测试真的打开发推页面。
    const opened = await page.evaluate(() => {
      const original = window.open; let args;
      try { window.open = (...value) => { args = value; return null; }; document.getElementById('reportPost').click(); } finally { window.open = original; }
      return args;
    });
    const postUrl = new URL(opened[0]), postText = postUrl.searchParams.get('text');
    check(postUrl.origin === 'https://x.com' && postUrl.pathname === '/intent/post' && !/0x[0-9a-f]/i.test(decodeURIComponent(opened[0])) && opened[1] === '_blank' && opened[2] === 'noopener', '发到 X 使用无地址的文字、安全新窗口');
    check(postText.includes(String(matchNumber)) && postText.includes(String(terminal.report.seen)) && postUrl.searchParams.get('url') === BASE, '发推包含场次、上场笔数及无查询参数的页面网址');
    const src = await page.getAttribute('#report img', 'src');
    await page.click('#langBtn');
    await page.waitForFunction(old => { const i = document.querySelector('#report img'); return i.getAttribute('src') && i.getAttribute('src') !== old && i.naturalWidth === 1200; }, src);
    check(await page.isVisible('#report') && (await page.textContent('#report .report-nav')).includes(`第 ${matchNumber} 场`), '切换中文重新生成图片，弹窗及场次保持');
    const zhSrc = await page.getAttribute('#report img', 'src');
    await page.click('#langBtn');
    await page.waitForFunction(old => { const i = document.querySelector('#report img'); return i.getAttribute('src') && i.getAttribute('src') !== old && i.naturalWidth === 1200; }, zhSrc);
    await page.screenshot({ path: shots + 'report.png' });
    await page.keyboard.press('Escape');
    // 点按钮只打开空查地址面板，不传入地址，不产生历史查询。
    await page.click('#lookupBtn');
    if (await page.isVisible('#lookup')) {
      await page.click('#reportBtn'); await page.keyboard.press('Escape');
      check(await page.isHidden('#report') && await page.isVisible('#lookup'), 'Esc 只关战报，空查地址面板保留');
      await page.keyboard.press('Escape'); check(await page.isHidden('#lookup'), '再次 Esc 关闭查地址面板');
    }
    await page.click('#reportBtn'); await page.keyboard.press('t');
    check(await page.isHidden('#reportBtn') && await page.isHidden('#report') && await page.isHidden('#reportNotice'), 'TV 模式隐藏战报按钮、弹窗和提示条');
    await page.keyboard.press('t');
    check(await page.isVisible('#reportBtn') && await page.isHidden('#report') && await page.evaluate(() => window.__debug.reports().length === 1), '退出 TV 恢复入口并保留快照，弹窗保持关闭');
    check(errs.length === 0, '战报桌面无页面错误' + (errs.length ? '：' + errs.join(' | ') : ''));
    await page.close();

    const m = await open(BASE + '?capture&lang=zh', { width: 390, height: 844 });
    await m.page.waitForFunction(() => window.__debug?.state().rpcOk && window.__debug.state().seen > 0, null, { timeout: 30000 });
    await m.page.evaluate(() => window.__debug.endMatch());
    await m.page.waitForFunction(() => window.__debug.reports().length === 1);
    await m.page.click('#reportBtn');
    await m.page.waitForFunction(() => document.querySelector('#report img').naturalWidth === 1200);
    const layout = await m.page.evaluate(() => {
      const tools = document.getElementById('tools'), a = tools.getBoundingClientRect(), b = document.getElementById('board').getBoundingClientRect();
      const rows = new Set([...tools.querySelectorAll('button')].filter(e => e.getClientRects().length).map(e => Math.round(e.getBoundingClientRect().top)));
      return { scrollW: document.documentElement.scrollWidth, imageW: document.querySelector('#report img').getBoundingClientRect().width, rows: rows.size,
        overlap: a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom };
    });
    check(layout.scrollW <= 390 && layout.imageW <= 390, `手机战报完整显示，无横向滚动：${JSON.stringify(layout)}`);
    check(layout.rows <= 2 && !layout.overlap, '手机工具栏最多两行且不与比分牌重叠');
    await m.page.screenshot({ path: shots + 'report-mobile.png' });
    check(m.errs.length === 0, '战报手机无页面错误' + (m.errs.length ? '：' + m.errs.join(' | ') : ''));
    await m.page.close();
  }
  // ---- 1f. 城市主网观察（轻量模式也执行，无历史回填） ----
  let mapRequests;
  {
    const started = [];
    let feeHistory = 0;
    const { page, errs, traffic } = await open(BASE + '?place=map&lang=zh', { width: 1440, height: 900 }, {
      onRequest(request) {
        if (request.method() !== 'POST' || new URL(request.url()).origin !== mainnetOrigin) return;
        started.push(performance.now());
        if (request.postDataJSON()?.method === 'eth_feeHistory') feeHistory++;
      },
    });
    try {
      await page.waitForSelector('.city-pulse');
      await page.waitForTimeout(30_000);
      mapRequests = started.filter(at => at < started[0] + 30_000).length;
      const pulse = await page.locator('.city-pulse b').allTextContents();
      const live = pulse.slice(0, 2).some(text => Number(text.replace(/[,\s]|USDC/g, '')) > 0);
      const city = await page.evaluate(() => window.__debug.city());
      check(live && city.windowEvents > 0, '地图脉搏条显示真实链上流转额或事件数：' + pulse.join(' / '));
      check(feeHistory <= 1, '地图 30 秒内 eth_feeHistory 请求 ' + feeHistory + ' 次');
      const count = await traffic();
      check(count.requests > 0 && count.bytes > 0, '城市主网流量已计入总计：' + JSON.stringify({ ...count, feeHistory }));
      check(errs.length === 0, '城市主网观察无页面错误' + (errs.length ? '：' + errs.join(' | ') : ''));
    } finally {
      await page.close();
    }
  }
  // ---- 2.2 首页与旧地址深链（轻量模式也执行） ----
  {
    const started = [];
    const { page, errs } = await open(BASE, { width: 1440, height: 900 }, {
      onRequest(request) {
        if (request.method() === 'POST' && new URL(request.url()).origin === mainnetOrigin) started.push(performance.now());
      },
    });
    try {
      await page.waitForFunction(() => Boolean(window.__debug?.place?.()), null, { timeout: 30_000 });
      check(await page.evaluate(() => window.__debug.place().current === 'map'), '主网桌面打开 / 首屏为地图');
      await page.waitForTimeout(30_000);
      const count = started.filter(at => at < started[0] + 30_000).length;
      const diff = Math.abs(count - mapRequests);
      const rateRatio = Math.min(count, mapRequests) / Math.max(count, mapRequests);
      check(count > 0 && mapRequests > 0 && (diff <= 2 || rateRatio >= 0.8),
        `首 30 秒 RPC 请求数：/ 为 ${count}，显式地图为 ${mapRequests}，差 ${diff} 次`);
      check(errs.length === 0, '地图首页主网观察无页面错误 ' + errs.join(' | '));
    } finally {
      await page.close();
    }

  }
  }
  // ---- 2.2 旧地址深链中的查地址部分 ----
  {
    if (LOOKUP_ONLY) log('2.2 旧地址深链（离线模拟）');
    const addr = homeCheckAddr ?? Object.keys(REGISTRY.mainnet.contracts)[0];
    const indexPages = [], historyReads = [];
    const addressTopic = addr.slice(2).toLowerCase().padStart(64, '0');
    const address = await open(BASE + '?addr=' + addr, { width: 1440, height: 900 }, {
      // 完整模式复用已确认两页可读完的地址。轻量模式的索引首页由本地模拟。
      emptyIndex: LIGHT && !LOOKUP_ONLY,
      onRequest(request) {
        const url = new URL(request.url());
        if (url.origin === new URL(BASE).origin && url.pathname === '/api/transfers') {
          indexPages.push({ dir: url.searchParams.get('dir'), cursor: url.searchParams.has('cursor'), limit: url.searchParams.get('limit') });
          return;
        }
        if (url.origin !== mainnetOrigin || request.method() !== 'POST') return;
        const body = request.postDataJSON();
        for (const { method, params } of Array.isArray(body) ? body : [body]) {
          if (method === 'eth_getLogs' && JSON.stringify(params?.[0]?.topics ?? []).toLowerCase().includes(addressTopic)) {
            historyReads.push(params[0]);
          }
        }
      },
    });
    try {
      await address.page.waitForFunction(() => Boolean(window.__debug?.place?.()), null, { timeout: 30_000 });
      check(await address.page.evaluate(() => window.__debug.place().current === 'stadium'), '旧地址深链首屏仍为体育场');
      await address.page.waitForTimeout(30_000);
      const lookup = await address.page.evaluate(() => window.__debug.lookup?.());
      check(lookup?.expanded && new URL(address.page.url()).searchParams.get('view') === 'full', '旧地址深链默认展开并同步 view=full');
      const [gap] = historyReads, head = lookup?.scan?.head;
      // 实时轮询可以补一次链头之后的空档，双向读取同一段原生转账日志。
      const gapTopics = [[TRANSFER_TOPIC, addressTopic], [TRANSFER_TOPIC, null, addressTopic]];
      const liveGap = gap && Number.isSafeInteger(head) && Number(gap.fromBlock) > head && Number(gap.toBlock) >= Number(gap.fromBlock)
        && historyReads.length <= gapTopics.length && historyReads.every((filter, index) => filter.address === USDC_NATIVE_LOG
          && filter.fromBlock === gap.fromBlock && filter.toBlock === gap.toBlock && JSON.stringify(filter.topics) === JSON.stringify(gapTopics[index]));
      check(lookup?.scan?.source === 'index' && indexPages.length === 2 &&
        indexPages.some(page => page.dir === 'out') && indexPages.some(page => page.dir === 'in') &&
        indexPages.every(page => !page.cursor && page.limit === '500') && (!historyReads.length || liveGap),
        `地址深链 30 秒内读取两方向索引首页且无历史扫描：${JSON.stringify({ indexPages, head, historyReads })}`);
      check(address.errs.length === 0, '旧地址深链无页面错误 ' + address.errs.join(' | '));
    } finally {
      await address.page.close();
    }
  }
  if (!LOOKUP_ONLY) {
  // ---- 1g. 造币厂主网观察（轻量模式也执行） ----
  {
    const before = { ...mainnetTraffic };
    let receipts = 0;
    const { page, errs, traffic } = await open(BASE + '?place=mint&lang=zh', { width: 1440, height: 900 }, {
      onRequest(request) {
        if (request.method() !== 'POST' || new URL(request.url()).origin !== mainnetOrigin) return;
        if (request.postDataJSON()?.method === 'eth_getTransactionReceipt') receipts++;
      },
    });
    try {
      await page.waitForSelector('.venue-shell[data-venue=mint] .venue-scoreboard');
      await page.waitForTimeout(30000);
      const receiptCount = receipts;
      const { backfill, actions } = await page.evaluate(() => window.__debug.venue('mint'));
      const rows = await page.locator('.venue-shell[data-venue=mint] .venue-feed-row').count();
      log('造币厂主网 30 秒', { backfill, actions, rows, receipts: receiptCount });
      check(backfill.status === 'ready' && Number.isInteger(backfill.requests) &&
        backfill.requests > 0 && backfill.requests <= 6, '造币厂回填完成且请求 ≤6 次');
      check(Number.isFinite(backfill.bytes) && backfill.bytes >= 0 && backfill.bytes <= 60_000,
        '造币厂回填响应 ≤60 KB');
      check(rows > 0 || (backfill.status === 'ready' && backfill.events === 0 && Boolean(backfill.emptyReason)),
        '造币厂流水非空，或回填已完成且记录了零条的原因');
      check(receiptCount <= 5, '造币厂 30 秒内 eth_getTransactionReceipt 请求 ' + receiptCount + ' 次');
      const count = await traffic();
      check(count.requests > 0 && count.bytes > 0 &&
        mainnetTraffic.requests - before.requests >= count.requests && mainnetTraffic.bytes - before.bytes >= count.bytes,
        '造币厂主网流量已计入总计：' + JSON.stringify(count));
      check(errs.length === 0, '造币厂主网观察无页面错误' + (errs.length ? '：' + errs.join(' | ') : ''));
    } finally {
      await page.close();
    }
  }
  // ---- 1h. 跨链桥主网观察（轻量模式也执行） ----
  {
    const before = { ...mainnetTraffic };
    let receipts = 0;
    const { page, errs, traffic } = await open(BASE + '?place=map&focus=bridge&lang=zh', { width: 1440, height: 900 }, {
      onRequest(request) {
        if (request.method() !== 'POST' || new URL(request.url()).origin !== mainnetOrigin) return;
        if (request.postDataJSON()?.method === 'eth_getTransactionReceipt') receipts++;
      },
    });
    try {
      await page.locator('.city-panel .city-primary').click();
      await page.waitForFunction(() => window.__debug.place().current === 'bridge' && !window.__debug.place().transition);
      await page.waitForTimeout(30_000);
      const { backfill } = await page.evaluate(() => window.__debug.venue('bridge'));
      const rows = await page.locator('[data-venue=bridge] .venue-feed-row').count();
      check(backfill.status === 'ready' && Number.isFinite(backfill.bytes) && backfill.bytes <= 120_000,
        '跨链桥回填完成且响应 ≤120 KB ' + JSON.stringify(backfill));
      check(rows > 0 || (backfill.status === 'ready' && backfill.events === 0 && Boolean(backfill.emptyReason)),
        '跨链桥流水非空，或回填已完成且记录了零条的原因');
      check(receipts === 0, `跨链桥 30 秒内 eth_getTransactionReceipt 请求 ${receipts} 次`);
      const count = await traffic();
      check(count.requests > 0 && count.bytes > 0 &&
        mainnetTraffic.requests - before.requests >= count.requests && mainnetTraffic.bytes - before.bytes >= count.bytes,
        '跨链桥主网流量已计入总计 ' + JSON.stringify(count));
      check(errs.length === 0, '跨链桥主网观察无页面错误 ' + errs.join(' | '));
    } finally {
      await page.close();
    }
  }
  // ---- 1i. 售货机巷主网观察（轻量模式也执行） ----
  {
    const detailReads = { eth_getTransactionReceipt: 0, eth_getTransactionByHash: 0 };
    const { page, errs } = await open(BASE + '?place=map&focus=vending&lang=zh', { width: 1440, height: 900 }, {
      onRequest(request) {
        if (request.method() !== 'POST' || new URL(request.url()).origin !== mainnetOrigin) return;
        const method = request.postDataJSON()?.method;
        if (Object.hasOwn(detailReads, method)) detailReads[method]++;
      },
    });
    try {
      await page.locator('.city-panel .city-primary').click();
      await page.waitForFunction(() => window.__debug.place().current === 'vending' && !window.__debug.place().transition);
      await page.waitForTimeout(30_000);
      const { backfill } = await page.evaluate(() => window.__debug.venue('vending'));
      const rows = await page.locator('[data-venue=vending] .venue-feed-row').count();
      const emptyReason = rows ? '' : await page.locator('[data-venue=vending] .venue-feed-notice').allTextContents();
      log('售货机巷主网 30 秒', { backfill, rows, emptyReason, detailReads });
      // 快照已覆盖链头时无需补读，调试状态只记录快照覆盖范围。
      const snapshotAtHead = backfill.snapshot && backfill.snapshot.toBlock === backfill.head;
      const { requests = snapshotAtHead ? 0 : undefined, bytes = snapshotAtHead ? 0 : undefined } = backfill;
      check(backfill.status === 'ready' && Number.isInteger(requests) && requests >= (snapshotAtHead ? 0 : 1)
        && requests <= 6, '售货机巷回填完成且请求 ≤6 次');
      check(Number.isFinite(bytes) && bytes >= 0 && bytes <= 80_000,
        '售货机巷回填响应 ≤80 KB');
      check(rows > 0 || (backfill.events === 0 && Boolean(backfill.emptyReason) && emptyReason.some(text => text.trim())),
        '售货机巷流水非空，或页面显示零条的原因');
      check(Object.values(detailReads).every(count => count === 0), '售货机巷无详情 RPC ' + JSON.stringify(detailReads));
      check(errs.length === 0, '售货机巷主网观察无页面错误 ' + errs.join(' | '));
    } finally {
      await page.close();
    }
  }
  // ---- 1j. 灯塔主网观察（轻量模式也执行） ----
  {
    const signature = ({ address, topics }) => JSON.stringify({ address, topics });
    const rolling = new Map([
      ...buildL0Filter(NETS.mainnet).map(filter => [signature(filter), MAX_BLOCKS]),
      [signature(buildBridgeFilter(NETS.mainnet)), 60],
    ]);
    // 常驻轮询按相同的过滤器和不断向前的区块窗口读取。
    const cursors = new Map();
    const counts = { map: 0, entry: 0, lighthouse: 0 };
    const additional = [];
    let phase = 'startup';
    const { page, errs } = await open(BASE + '?place=map&focus=lighthouse&lang=zh', { width: 1440, height: 900 }, {
      onRequest(request) {
        const url = new URL(request.url());
        if (url.origin === BASE.slice(0, -1) && url.pathname === '/api/transfers') {
          if (phase === 'entry' || phase === 'lighthouse') additional.push({ path: url.pathname });
          return;
        }
        if (url.origin !== mainnetOrigin || request.method() !== 'POST') return;
        if (Object.hasOwn(counts, phase)) counts[phase]++;
        const body = request.postDataJSON();
        for (const { method, params } of Array.isArray(body) ? body : [body]) {
          if (method === 'eth_blockNumber' || method === 'eth_feeHistory') continue;
          const filter = params?.[0];
          const key = method === 'eth_getLogs' && filter ? signature(filter) : null;
          const from = Number(filter?.fromBlock);
          const to = Number(filter?.toBlock);
          const previous = cursors.get(key) ?? -1;
          const live = rolling.has(key) && Number.isSafeInteger(from) && Number.isSafeInteger(to) &&
            to >= from && to - from + 1 <= rolling.get(key) && from > previous;
          if (live) cursors.set(key, to);
          else if (phase === 'entry' || phase === 'lighthouse') additional.push({ method, params });
        }
      },
    });
    try {
      await page.waitForSelector('.city-pulse');
      await page.waitForFunction(() => window.__debug.feed()?.lastBlock > 0);
      phase = 'map';
      const mapStart = performance.now();
      await page.waitForTimeout(60_000);
      const mapSeconds = (performance.now() - mapStart) / 1000;
      const mapWhales = await page.evaluate(() => window.__debug.city().counts.whale);
      phase = 'entry';
      await page.locator('.city-panel .city-primary').click();
      await page.waitForFunction(() => window.__debug.place().current === 'lighthouse' && !window.__debug.place().transition);
      const rows = page.locator('[data-venue=lighthouse] .venue-feed-row');
      const replayed = await page.evaluate(() => window.__debug.venue('lighthouse').replayed);
      const arrivalRows = await rows.count();
      check(replayed > 0 && arrivalRows > 0 || mapWhales === 0 && replayed === 0,
        '地图捕获的巨鲸应回放到航海日志');
      if (replayed === 0 && mapWhales === 0) log('灯塔回放 0 条：地图停留期间未观察到巨鲸');
      phase = 'lighthouse';
      const lighthouseStart = performance.now();
      await page.waitForTimeout(20_000);
      const lighthouseSeconds = (performance.now() - lighthouseStart) / 1000;
      const mapRate = counts.map / mapSeconds;
      const lighthouseRate = counts.lighthouse / lighthouseSeconds;
      const deviation = mapRate > 0 ? Math.abs(lighthouseRate / mapRate - 1) : Infinity;
      const expectedLighthouseRequests = mapRate * lighthouseSeconds;
      const lighthouseRequestDelta = Math.abs(counts.lighthouse - expectedLighthouseRequests);
      log('灯塔主网观察', { mapWhales, replayed, arrivalRows, rows: await rows.count(), counts,
        mapSeconds, lighthouseSeconds, mapRequestsPerMinute: mapRate * 60,
        lighthouseRequestsPerMinute: lighthouseRate * 60, deviation, expectedLighthouseRequests, lighthouseRequestDelta, additional });
      check(additional.length === 0, '进入及停留灯塔期间无额外回填请求');
      check(deviation <= 0.20 || lighthouseRequestDelta <= 2, '灯塔与地图的 RPC 速率差异 ≤20% 或窗口请求数差 ≤2');
      check(errs.length === 0, '灯塔主网观察无页面错误 ' + errs.join(' | '));
    } finally {
      await page.close();
    }
  }
  // ---- 1k. 汇兑所主网观察（轻量模式也执行） ----
  {
    const escrow = Object.keys(REGISTRY.mainnet.contracts).find(address => REGISTRY.mainnet.contracts[address].role === 'fx');
    const firstL0 = [];
    let receipts = 0;
    const { page, errs, traffic } = await open(BASE + '?place=map&focus=fx&lang=zh', { width: 1440, height: 900 }, {
      onRequest(request) {
        if (request.method() !== 'POST' || new URL(request.url()).origin !== mainnetOrigin) return;
        const { method, params } = request.postDataJSON();
        if (method === 'eth_getTransactionReceipt') receipts++;
        const filter = params?.[0];
        if (method === 'eth_getLogs' && Array.isArray(filter?.address) && filter.address.includes(escrow) &&
          Array.isArray(filter.topics?.[0]) && (!firstL0.length || firstL0[0].from === filter.fromBlock)) {
          firstL0.push({ from: filter.fromBlock, topics: filter.topics[0], request });
        }
      },
    });
    try {
      await page.locator('.city-panel .city-primary').click();
      await page.waitForFunction(() => window.__debug.place().current === 'fx' && !window.__debug.place().transition);
      await page.waitForTimeout(30_000);
      const { backfill } = await page.evaluate(() => window.__debug.venue('fx'));
      const rows = await page.locator('[data-venue=fx] .venue-feed ol button').count();
      const notices = await page.locator('[data-venue=fx] .venue-feed-notice').allTextContents();
      const complete = backfill.status === 'ready' && !backfill.incomplete;
      const partial = (backfill.status === 'incomplete' || (backfill.status === 'ready' && backfill.incomplete))
        && Boolean(backfill.incompleteReason);
      log('汇兑所主网 30 秒', { backfill, rows, notices, receipts, traffic: await traffic() });
      check(complete || partial, '汇兑所回填已完成，或有不完整原因');
      check(Number.isInteger(backfill.requests) && backfill.requests > 0 && backfill.requests <= 12 &&
        Number.isFinite(backfill.bytes) && backfill.bytes >= 0 && backfill.bytes <= 80_000,
        '汇兑所回填请求 ≤12 次，响应 ≤80 KB');
      check(rows > 0 || (Boolean(backfill.emptyReason) && notices.some(text => text.trim())),
        '汇兑所流水非空，或页面显示零条的原因');
      check(receipts === 0, '汇兑所未读取交易收据');
      check(firstL0.length === 1 && firstL0[0].topics.length === 10 && new Set(firstL0[0].topics).size === 10,
        '首批 L0 单次查询包含 10 个 topic0');
      if (firstL0[0]) {
        const response = await firstL0[0].request.response();
        const body = await response?.json().catch(() => null);
        check(Array.isArray(body?.result), '首批 10 个 topic0 查询成功 ' + JSON.stringify(body?.error ?? null));
      }
      check(errs.length === 0, '汇兑所主网观察无页面错误 ' + errs.join(' | '));
    } finally {
      await page.close();
    }
  }
  // ---- 1l. 金库主网观察（轻量模式也执行） ----
  {
    let receipts = 0;
    const { page, errs } = await open(BASE + '?place=map&focus=vault&lang=zh', { width: 1440, height: 900 }, {
      onRequest(request) {
        if (request.method() !== 'POST' || new URL(request.url()).origin !== mainnetOrigin) return;
        const body = request.postDataJSON();
        for (const { method } of [body].flat()) if (method === 'eth_getTransactionReceipt') receipts++;
      },
    });
    try {
      await page.locator('.city-panel .city-primary').click();
      await page.waitForFunction(() => window.__debug.place().current === 'vault' && !window.__debug.place().transition);
      await page.waitForTimeout(30_000);
      const { backfill } = await page.evaluate(() => window.__debug.venue('vault'));
      const vault = page.locator('[data-venue=vault]');
      const rows = await vault.locator('.venue-feed-row').count();
      const notice = rows ? '' : await vault.locator('.venue-feed-notice').allTextContents();
      log('金库主网 30 秒', { backfill, rows, notice, receipts });
      check(backfill.status === 'ready' && Number.isInteger(backfill.requests) &&
        backfill.requests > 0 && backfill.requests <= 6, '金库回填完成且请求 ≤6 次');
      check(Number.isFinite(backfill.bytes) && backfill.bytes >= 0 && backfill.bytes <= 80_000,
        '金库回填响应 ≤80 KB');
      check(rows > 0 || (backfill.events === 0 && Boolean(backfill.emptyReason) && notice.some(text => text.trim())),
        '金库流水非空，或页面显示零条的原因');
      check(receipts === 0, '金库未读取交易收据');
      check(errs.length === 0, '金库主网观察无页面错误 ' + errs.join(' | '));
    } finally {
      await page.close();
    }
  }
  // ---- 1m. 夜市、钥匙铺主网观察（轻量模式也执行） ----
  for (const [id, label] of [['bazaar', '夜市'], ['keys', '钥匙铺']]) {
    let pairRequests = 0;
    const { page, errs } = await open(BASE + '?place=map&focus=' + id + '&lang=zh', { width: 1440, height: 900 }, {
      onRequest(request) {
        if (id !== 'bazaar' || request.method() !== 'POST' || new URL(request.url()).origin !== mainnetOrigin) return;
        for (const { method, params } of [request.postDataJSON()].flat()) {
          if (method === 'eth_getTransactionReceipt' || (method === 'eth_call' &&
              ['0x0dfe1681', '0xd21220a7'].includes(params?.[0]?.data))) pairRequests++;
        }
      },
    });
    try {
      await page.locator('.city-panel .city-primary').click();
      await page.waitForFunction(id => window.__debug.venue?.(id)?.liveQuery?.running, id);
      await page.waitForTimeout(30_000);
      const { liveQuery } = await page.evaluate(id => window.__debug.venue(id), id);
      const rows = await page.locator('[data-venue=' + id + '] .venue-feed-row').count();
      const emptyReason = id !== 'bazaar' || rows ? undefined : liveQuery.skippedBlocks ? '成交过密，已跳过区块'
        : liveQuery.error ? '专属查询失败：' + liveQuery.error
        : liveQuery.cursor == null ? '观察期间未完成有效区块查询' : '观察区块内没有可解析的成交';
      log(label + '主网 30 秒', { liveQuery, rows, pairRequests, emptyReason });
      check(liveQuery.rounds >= 2, label + '专属查询轮数 ≥2');
      check(liveQuery.requests <= 3, label + '专属查询请求 ≤3 次');
      check(Number.isFinite(liveQuery.maxRequestBytes) && liveQuery.maxRequestBytes <= 36_000, label + '每次专属查询响应 ≤36 KB');
      if (id === 'bazaar') {
        check(pairRequests <= 8, '夜市币对识别请求 ≤8 次');
        check(rows > 0 || Boolean(emptyReason), '夜市流水非空，或日志记录原因');
      }
      check(errs.length === 0, label + '主网观察无页面错误 ' + errs.join(' | '));
    } finally {
      await page.close();
    }
  }
  // ---- 1n. 金店、公寓楼主网观察（轻量模式也执行） ----
  for (const [id, label] of [['gold', '金店'], ['apartments', '公寓楼']]) {
    const { page, errs } = await open(BASE + '?place=map&focus=' + id + '&lang=zh', { width: 1440, height: 900 });
    try {
      await page.locator('.city-panel .city-primary').click();
      await page.waitForFunction(id => window.__debug.venue?.(id)?.liveQuery?.running, id);
      await page.waitForTimeout(30_000);
      const { liveQuery } = await page.evaluate(id => window.__debug.venue(id), id);
      check(liveQuery.rounds >= 2, label + '专属查询轮数 ≥2');
      check(liveQuery.requests <= 3, label + '专属查询请求 ≤3 次');
      check(Number.isFinite(liveQuery.maxRequestBytes) && liveQuery.maxRequestBytes <= 36_000, label + '每次专属查询响应 ≤36 KB');
      if (id === 'gold') {
        const rows = await page.locator('[data-venue=gold] .venue-feed-row').count();
        const emptyReason = rows ? undefined : liveQuery.skippedBlocks ? '成交过密，已跳过区块'
          : liveQuery.error ? '专属查询失败：' + liveQuery.error
          : liveQuery.cursor == null ? '观察期间未完成有效区块查询' : '观察区块内无可展示的铸造、销毁或柜台过户';
        log(label + '主网 30 秒', { liveQuery, rows, emptyReason });
        check(rows > 0 || Boolean(emptyReason), '金店流水非空，或日志记录原因');
      } else {
        log(label + '主网 30 秒', { liveQuery });
      }
      check(errs.length === 0, label + '主网观察无页面错误 ' + errs.join(' | '));
    } finally {
      await page.close();
    }
  }
  if (LIGHT) log('轻量模式：跳过地图四分钟抽样');
  else {
    const topicGroups = [...BAZAAR_FILTERS, ...KEYS_FILTERS].map(filter => filter.topics[0]);
    let samples = 0;
    const { page, errs } = await open(BASE + '?place=map&focus=bazaar&lang=zh', { width: 1440, height: 900 }, {
      onRequest(request) {
        if (request.method() !== 'POST' || new URL(request.url()).origin !== mainnetOrigin) return;
        for (const { method, params } of [request.postDataJSON()].flat()) {
          const firstTopic = [params?.[0]?.topics?.[0]].flat();
          if (method === 'eth_getLogs' && topicGroups.some(group =>
            group.length === firstTopic.length && group.every(topic => firstTopic.includes(topic)))) samples++;
        }
      },
    });
    try {
      await page.waitForFunction(() => window.__debug?.place?.()?.current === 'map');
      await page.waitForTimeout(240_000);
      log('主网地图四分钟抽样', { samples });
      check(samples > 0 && samples <= 2, '地图四分钟抽样 1–2 次');
      check(errs.length === 0, '地图主网抽样无页面错误 ' + errs.join(' | '));
    } finally {
      await page.close();
    }
  }
  // ---- 2. 手机竖屏 ----
  {
    const { page, errs } = await open(BASE + '?capture', { width: 390, height: 844 });
    await page.waitForTimeout(12000);
    await page.screenshot({ path: shots + 'mobile.png' });
    const lay = await page.evaluate(() => {
      const ids = ['brand', 'board', 'tools', 'bar'], r = Object.fromEntries(ids.map((i) => [i, document.getElementById(i).getBoundingClientRect()]));
      const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const overlaps = [];
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (hit(r[ids[i]], r[ids[j]])) overlaps.push(ids[i] + '×' + ids[j]);
      return { scrollW: document.documentElement.scrollWidth, w: innerWidth, overlaps };
    });
    log('手机布局', lay);
    check(lay.scrollW <= lay.w, '手机无横向滚动');
    check(lay.overlaps.length === 0, '手机面板不重叠' + (lay.overlaps.length ? '：' + lay.overlaps.join(',') : ''));
    check(errs.length === 0, '手机无页面错误' + (errs.length ? '：' + errs.slice(0, 3).join(' | ') : ''));
    await page.close();
  }
  // ---- 3. 测试网 ----
  {
    const { page, errs } = await open(BASE + '?net=testnet&capture', { width: 1280, height: 720 });
    await page.waitForTimeout(12000);
    const s = await state(page);
    log('测试网 12s', s);
    await page.screenshot({ path: shots + 'testnet.png' });
    check(s.rpcOk && s.totalRead > 0, `测试网读到 ${s.totalRead} 笔`);
    check(errs.length === 0, '测试网无页面错误' + (errs.length ? '：' + errs.slice(0, 3).join(' | ') : ''));
    await page.close();
  }
  }
} catch (e) {
  log(e.stack ?? e.message);
  fails.push('测试异常中断：' + e.message.split('\n')[0]); // 异常必须计为失败，不能让 finally 打印"全部通过"
} finally {
  try { await browser?.close(); } finally { server.kill(); }
  log(`主网 RPC 流量：${mainnetTraffic.requests} 次请求，${(mainnetTraffic.bytes / 1024).toFixed(1)} KB（仅页面内，不含脚本直连）`);
  reportBudgetOverages();
  log(fails.length ? `失败 ${fails.length} 项：\n - ${fails.join('\n - ')}` : '全部通过');
  process.exitCode = fails.length ? 1 : 0;
}
