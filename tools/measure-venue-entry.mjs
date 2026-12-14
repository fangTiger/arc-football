// 在预览构建上测量真实按钮进场，链上请求在浏览器内离线返回。
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:8961';
const venues = ['dock', 'vending', 'mint', 'stadium', 'cinema'];
const repeats = Number(process.env.VENUE_ENTRY_REPEATS ?? 3);
const dwell = 1500;
const browser = await chromium.launch({
  executablePath: process.env.CITY_E2E_CHROMIUM || undefined,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});

const percentile = (values, fraction) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * fraction) - 1];
const round = value => Math.round(value * 10) / 10;
const results = Object.fromEntries(venues.map(id => [id, []]));
try {
  for (let sample = 0; sample < repeats; sample++) {
    for (const id of venues) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
      try {
        const page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', {
          offline: false, latency: 60, downloadThroughput: 1_000_000, uploadThroughput: 500_000,
        });
        await page.addInitScript(() => {
          window.__cityE2E = { cinema: { mediaBase: '' } };
          localStorage.setItem('arc-city-guide-seen', 'seen');
          localStorage.setItem('arc-city-hints', 'seen');
          const nativeFetch = window.fetch.bind(window);
          window.fetch = (input, init) => {
            const url = new URL(input instanceof Request ? input.url : input, location.href);
            if (url.pathname.startsWith('/api/') || url.origin !== location.origin) {
              if (!init?.body) return Promise.resolve(new Response(null, { status: 503 }));
              const { id, method } = JSON.parse(init.body);
              const empty = { eth_blockNumber: '0x100', eth_getLogs: [], eth_call: '0x',
                eth_getBlockByNumber: { timestamp: '0x' + Math.floor(Date.now() / 1000).toString(16) },
                eth_feeHistory: { oldestBlock: '0xf7', gasUsedRatio: Array(10).fill(.6) } };
              return Promise.resolve(Response.json({ jsonrpc: '2.0', id, result: empty[method] ?? null }));
            }
            return nativeFetch(input, init);
          };
          const probe = window.__entryProbe = { frames: [] };
          let previous;
          requestAnimationFrame(function frame(now) {
            if (previous != null) probe.frames.push({ now, gap: now - previous });
            previous = now;
            const place = window.__debug?.place?.();
            if (probe.boot == null && document.getElementById('city-boot')?.dataset.phase === 'ready') probe.boot = now;
            if (probe.clicked != null && place?.current === probe.id && place.render.calls > 0) {
              probe.active ??= now - probe.clicked;
              if (!place.transition && !place.renderPaused) {
                probe.interactive = now - probe.clicked;
                return;
              }
            }
            requestAnimationFrame(frame);
          });
        });
        await page.goto(base + '/?place=map&focus=' + id + '&lang=zh');
        await page.waitForFunction(() => window.__entryProbe.boot != null, null, { timeout: 30_000 });
        const button = page.locator('.city-panel .city-primary');
        await button.evaluate((element, id) => {
          const probe = window.__entryProbe;
          probe.id = id;
          element.addEventListener('pointerenter', () => { probe.hover = performance.now(); }, { once: true });
          element.addEventListener('click', () => { probe.clicked = performance.now(); }, { once: true, capture: true });
        }, id);
        await button.hover();
        await page.waitForFunction(dwell => performance.now() - window.__entryProbe.hover >= dwell, dwell);
        await button.click();
        await page.waitForFunction(() => window.__entryProbe.interactive > 0, null, { timeout: 30_000 });
        const timing = await page.evaluate(() => {
          const { boot, hover, clicked, active, interactive, frames } = window.__entryProbe;
          return { boot, active, interactive, frames: frames.filter(({ now, gap }) => now - gap >= hover && now < clicked)
            .map(({ gap }) => gap) };
        });
        assert.ok(timing.frames.length > 0 && timing.active <= timing.interactive, '应采到城市帧和完整进场');
        const result = { boot: round(timing.boot), active: round(timing.active), interactive: round(timing.interactive),
          cityP50: round(percentile(timing.frames, .5)), cityP95: round(percentile(timing.frames, .95)) };
        results[id].push(result);
        console.log(id, sample + 1, JSON.stringify(result));
      } finally {
        await context.close();
      }
    }
  }
  for (const [id, samples] of Object.entries(results)) {
    console.log(id, '中位数', JSON.stringify(Object.fromEntries(Object.keys(samples[0]).map(key =>
      [key, percentile(samples.map(sample => sample[key]), .5)]))));
  }
} finally {
  await browser.close();
}
