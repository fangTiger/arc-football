// README 截图：线上版本 + 主网真实数据（不注入任何数据）
// 1 比赛画面  2 详情卡  3 查地址网络图  4 球场布局
// 输出 PNG（2x）；放进仓库前缩到 1600 宽并转 JPG（quality 86），见 docs/screenshots/
import { chromium } from 'playwright';
import { homedir } from 'node:os';
const out = new URL('../docs/screenshots/', import.meta.url).pathname;
const chrome = homedir() + '/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const SITE = 'https://nightcity.captain-dock.xyz';

// 1. 比赛画面：等到有动画在演
await page.goto(`${SITE}/?lang=en`, { waitUntil: 'load' });
await page.waitForTimeout(8000);
for (let i = 0; i < 40; i += 1) {
  const s = await page.evaluate(() => window.__debug?.state?.()).catch(() => null);
  if (s?.anim?.kind && s.anim.kind !== 'idle') break;
  await page.waitForTimeout(1000);
}
await page.waitForTimeout(1200);
await page.screenshot({ path: out + '01-match.png' });
console.log('比赛', JSON.stringify(await page.evaluate(() => { const s = window.__debug.state(); return { minute: s.minute, score: s.score, anim: s.anim?.kind }; })));

// 2. 详情卡：点右侧动作列表第一项
const row = page.locator('#rows > *').first();
if (await row.count()) { await row.click(); await page.waitForTimeout(2500); await page.screenshot({ path: out + '02-detail-card.png' }); console.log('详情卡已截'); }
await page.keyboard.press('Escape');

// 3–4. 查地址：活跃地址的传球网络图与球场布局
const addr = '0x82916bee18fcef517b26c72d7cb5f13694e1db41';
await page.goto(`${SITE}/?lang=en&view=full&addr=${addr}`, { waitUntil: 'load' });
try { await page.waitForFunction(() => { const s = window.__debug?.lookup()?.scan; return s && ['done', 'confirm', 'paused'].includes(s.status); }, null, { timeout: 90000, polling: 1000 }); } catch { console.log('扫描未结束，按当前状态截图'); }
await page.waitForTimeout(4000);
await page.screenshot({ path: out + '03-pass-network.png' });
await page.click('#lookup [data-layout="pitch"]').catch(() => console.log('无球场布局按钮'));
await page.waitForTimeout(2500);
await page.screenshot({ path: out + '04-pitch-layout.png' });
console.log('查地址', JSON.stringify(await page.evaluate(() => { const l = window.__debug.lookup(); return { status: l.scan?.status, source: l.scan?.source, nodes: document.querySelectorAll('#lookup .pass-node').length }; })));
await browser.close();
