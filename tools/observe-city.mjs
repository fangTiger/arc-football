// 城市总线短时观察：打开本地构建，默认观察 3 分钟（主网只读、小数据量），每 30 秒记录一次 __debug.city()
// 用法：npm run build && node tools/observe-city.mjs [秒数]
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { chromium } from 'playwright';

const SECS = Number(process.argv[2] || 180);
const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '8943', '--strictPort'], { cwd: root, stdio: 'pipe' });
await new Promise((res) => { server.stdout.on('data', (d) => /Local/.test(d) && res()); setTimeout(res, 4000); });
const chrome = homedir() + '/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const traffic = { requests: 0, bytes: 0, methods: {} };
page.on('requestfinished', async (r) => {
  if (!/^https:\/\/rpc\.mainnet\.arc\.io/.test(r.url())) return;
  try {
    const m = r.postDataJSON()?.method || '?'; const body = await (await r.response()).body();
    traffic.requests++; traffic.bytes += body.length; traffic.methods[m] = (traffic.methods[m] || 0) + 1;
  } catch { /* 页面已关闭 */ }
});
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://127.0.0.1:8943/?capture', { waitUntil: 'load' });
// 城市总线在首帧后才加载，等它就绪再开始采样。
await page.waitForFunction(() => window.__debug?.city?.()?.counts, null, { timeout: 30000 });
const samples = [];
let maxLevel = 0;
for (let t = 0; t <= SECS; t += 10) {
  const c = await page.evaluate(() => window.__debug.city());
  maxLevel = Math.max(maxLevel, c.level);
  if (t % 30 === 0) {
    const nz = Object.fromEntries(Object.entries(c.counts).filter(([, n]) => n > 0));
    samples.push({ t, level: c.level, interval: c.interval, avgBytes: Math.round(c.avgBytes), lastPoll: c.lastPoll, counts: nz, dropped: c.dropped, skippedBlocks: c.skippedBlocks, bridge: c.bridge, skippedBridgeBlocks: c.skippedBridgeBlocks, lastSettle: c.lastSettle });
    console.log(JSON.stringify(samples.at(-1)));
  }
  if (t < SECS) await page.waitForTimeout(10000);
}
const st = await page.evaluate(() => window.__debug.state());
console.log(JSON.stringify({ summary: { secs: SECS, maxLevel, traffic: { ...traffic, kb: +(traffic.bytes / 1024).toFixed(1) }, totalRead: st.totalRead, totalShown: st.totalShown, skipped: st.skipped, rpcOk: st.rpcOk, pageErrors: errs } }));
await browser.close(); server.kill();
