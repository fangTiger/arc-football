import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(url);
await p.waitForFunction(() => window.__debug?.place?.()?.camera, null, { timeout: 60000 }).catch(()=>{});
await p.waitForTimeout(15000);
await p.screenshot({ path: out });
await b.close();
