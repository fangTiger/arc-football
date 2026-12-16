// 与原始测量使用相同视口、日期、启动参数与点击起点，另记录二次进屋和回城。
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { preview } from 'vite';
import { chromium } from 'playwright';

const out = process.argv[2] ?? 'output/city-map-e2e';
const label = process.argv[3] ?? 'after';
const port = Number(process.env.CITY_E2E_PORT);
if (port !== 8962) throw new Error('请设置 CITY_E2E_PORT=8962');
await mkdir(out, { recursive: true });
const server = await preview({ configLoader: 'runner', preview: { host: '127.0.0.1', port, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('console', message => {
    if (message.text().includes('场所加载失败')) console.error(message.text());
  });
  page.on('pageerror', error => console.error(error.stack));
  await page.addInitScript(() => {
    window.__cityE2E = { webgl2: 0, feeHistory: 0 };
    sessionStorage.setItem('arc-sound', '0');
    localStorage.setItem('arc-xmas-2026', JSON.stringify({ v: 1, ceremonySeen: true, ceremonyDay: '2000-01-01' }));
  });
  await page.goto('http://127.0.0.1:' + port + '/?season-date=2026-12-20T21:30', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => document.querySelector('#city-boot')?.dataset.phase === 'ready' && window.__debug?.xmasView, null, { timeout: 120000 });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: join(out, 'xmas-entry-overview-' + label + '.png') });
  const session = await page.context().newCDPSession(page);
  if (process.env.XMAS_CPU_PROFILE) await session.send('Profiler.enable');
  const result = {};
  for (const [phase, target, selector] of [
    ['first', 'xmas-house', '#city-house-entry'],
    ['return', 'map', '[data-house=exit]'],
    ['second', 'xmas-house', '#city-house-entry'],
  ]) {
    if (process.env.XMAS_CPU_PROFILE) await session.send('Profiler.start');
    result[phase] = await page.evaluate(({ target, selector }) => new Promise(resolve => {
      const start = performance.now(), marks = {}, longTasks = [];
      const observer = new PerformanceObserver(list => {
        for (const e of list.getEntries()) if (e.startTime >= start)
          longTasks.push([Math.round(e.startTime - start), Math.round(e.duration)]);
      });
      observer.observe({ type: 'longtask' });
      let frames = 0, last = start, maxGap = 0;
      function tick() {
        const time = performance.now(), elapsed = Math.round(time - start);
        maxGap = Math.max(maxGap, time - last);
        last = time;
        frames++;
        const place = window.__debug.place();
        const overlay = document.querySelector('[data-house-loading]');
        if (overlay && marks.loading == null) marks.loading = elapsed;
        if (place.transition && marks.transition == null) marks.transition = elapsed;
        if (place.current === target && !place.transition && !overlay && marks.ready == null) marks.ready = elapsed;
        if ((marks.ready != null && elapsed > marks.ready + 1500) || overlay?.dataset.stage === 'error' || elapsed > 30000) {
          observer.disconnect();
          const afterReveal = longTasks.filter(([at]) => at >= marks.ready && at < marks.ready + 1000);
          resolve({ marks, longTasks, maxGap: Math.round(maxGap), frames, afterReveal,
            stages: performance.getEntriesByType('mark').filter(e => e.startTime >= start && e.name.startsWith('xmas-entry:'))
              .map(e => [e.name, Math.round(e.startTime - start)]) });
          return;
        }
        requestAnimationFrame(tick);
      }
      document.querySelector(selector).click();
      requestAnimationFrame(tick);
    }), { target, selector });
    console.log(phase, JSON.stringify(result[phase]));
    if (process.env.XMAS_CPU_PROFILE) {
      const { profile } = await session.send('Profiler.stop');
      await writeFile(join(out, label + '-' + phase + '.cpuprofile'), JSON.stringify(profile));
    }
    if (result[phase].marks.ready == null) throw new Error('测量未等到场所稳定：' + phase);
  }
  await writeFile(join(out, 'xmas-entry-' + label + '.json'), JSON.stringify(result, null, 2) + '\n');
} finally {
  await browser?.close();
  await server.close();
}
