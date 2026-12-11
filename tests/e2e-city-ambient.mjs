import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { LAST_CINEMA_VISIT } from '../src/cinema/releases.js';

const shots = process.env.CITY_AMBIENT_SHOTS;
const shot = (page, name) => shots && page.screenshot({ path: shots + '/' + name + '.png' });
const camera = page => page.evaluate(() => window.__debug.place().camera);
const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));

export async function testAmbientMode(test, open, settled, lighthouseMock) {
  if (shots) mkdirSync(shots, { recursive: true });
  await test('夜景模式：工具栏、快捷键、巡游、全屏与原机位恢复', async (page, chunks) => {
    await page.addInitScript(() => {
      window.ambientWake = { requested: 0, released: 0 };
      Object.defineProperty(navigator, 'wakeLock', { value: { async request(kind) {
        if (kind !== 'screen') throw new Error('常亮锁类型错误');
        window.ambientWake.requested++;
        return { released: false, async release() { this.released = true; window.ambientWake.released++; } };
      } } });
    });
    await open(page, '?place=map&focus=cinema&lang=zh&capture=ambient');
    await settled(page, 'map');
    const intro = page.locator('.city-panel');
    await intro.getByRole('heading', { name: '放映厅' }).waitFor();
    await shot(page, 'cinema-exterior');
    const before = await camera(page);
    assert.ok(![...chunks].some(path => /\/assets\/night-mode-/.test(path)), '地图不预载夜景运行模块');

    const toggle = page.getByRole('button', { name: '夜景', exact: true });
    const exit = page.locator('#city-ambient-exit');
    const overlay = page.locator('.city-ambient-overlay');
    await toggle.click();
    await overlay.waitFor();
    await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
    await page.waitForFunction(() => window.ambientWake.requested === 1);
    assert.equal(await intro.isVisible(), false);
    assert.equal(await page.locator('#tools').isVisible(), false);
    assert.equal(await page.locator('.city-labels').isVisible(), false);
    await page.waitForFunction(before => {
      const position = window.__debug.place().camera;
      return Math.hypot(...position.map((value, i) => value - before[i])) > 300;
    }, before);
    await exit.waitFor({ state: 'hidden' });
    if (shots) await page.waitForTimeout(3300);
    await shot(page, 'night-patrol');
    await page.mouse.move(300, 300);
    await exit.waitFor();
    assert.equal(await exit.textContent(), '退出夜景');
    await page.keyboard.press('t');
    assert.equal(await page.locator('body').evaluate(body => body.classList.contains('tv')), false);
    await page.keyboard.press('Escape');
    await overlay.waitFor({ state: 'detached' });
    await page.waitForFunction(() => !document.fullscreenElement && window.ambientWake.released === 1);
    await intro.getByRole('heading', { name: '放映厅' }).waitFor();
    assert.ok(distance(before, await camera(page)) < .05, 'Esc 恢复原机位');
    assert.equal(new URL(page.url()).searchParams.get('focus'), 'cinema');

    await page.locator('#langBtn').click();
    await page.getByRole('button', { name: 'Night mode', exact: true }).waitFor();
    await page.keyboard.press('n');
    await overlay.waitFor();
    await page.keyboard.press('Tab');
    await exit.waitFor();
    assert.ok(await exit.evaluate(button => document.activeElement === button), 'Tab 可聚焦退出按钮');
    assert.equal(await exit.textContent(), 'Exit night mode');
    await exit.click();
    await overlay.waitFor({ state: 'detached' });
    await page.waitForFunction(() => !document.fullscreenElement && window.ambientWake.released === 2);
    assert.ok(distance(before, await camera(page)) < .05, '退出按钮恢复原机位');
  });

  const rpc = lighthouseMock();
  await test('夜景模式：模拟鲸鱼在落点切镜、金额字幕和恢复巡游', async page => {
    await page.addInitScript(() => {
      Object.defineProperty(document, 'fullscreenEnabled', { value: false });
    });
    await open(page, '?place=map&lang=zh&capture=ambient');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.feed()?.head);
    await page.keyboard.press('n');
    await page.locator('.city-ambient-overlay').waitFor();
    const before = await camera(page);
    const from = '0x' + 'a123'.padStart(40, '0');
    const to = '0x' + 'b123'.padStart(40, '0');
    rpc.add(await page.evaluate(() => Date.now()), [{ from, to, amount: 2_500_000 }]);
    const caption = page.locator('.city-ambient-caption');
    await page.getByText('2,500,000 USDC', { exact: true }).waitFor();
    await page.waitForFunction(() => {
      const [x, , z] = window.__debug.place().camera;
      return x > 1600 && z < -1450;
    });
    const atWhale = await camera(page);
    assert.ok(distance(before, atWhale) > 500, '镜头切到港口外的实际落点');
    if (shots) await page.waitForTimeout(1200);
    await shot(page, 'night-whale');
    await caption.waitFor({ state: 'hidden' });
    await page.waitForFunction(atWhale => {
      const position = window.__debug.place().camera;
      return Math.hypot(...position.map((value, i) => value - atWhale[i])) > 500;
    }, atWhale);
    assert.equal(await page.locator('#tools').isVisible(), false);
    await page.keyboard.press('Escape');
    await page.locator('#tools').waitFor();
  }, { respond: rpc.respond });

  const latest = 'ep16-card-payments';
  await test('夜景模式：放映厅入口卡、外观巨屏与节目单显示新集', async page => {
    await page.clock.install({ time: Date.UTC(2026, 11, 11) });
    await page.addInitScript(({ key, prior }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, String(prior));
      const fill = CanvasRenderingContext2D.prototype.fillText;
      window.cinemaBillboardText = [];
      CanvasRenderingContext2D.prototype.fillText = function (value, ...args) {
        if (this.canvas.width === 768 && this.canvas.height === 448) window.cinemaBillboardText.push(value);
        return fill.call(this, value, ...args);
      };
    }, { key: LAST_CINEMA_VISIT, prior: Date.UTC(2026, 11, 9) });
    await open(page, '?place=map&focus=cinema&lang=zh&capture=ambient');
    await settled(page, 'map');
    const intro = page.locator('.city-panel');
    const summary = intro.locator('.city-cinema-summary');
    await summary.getByText('新', { exact: true }).waitFor();
    assert.match(await summary.textContent(), /最新上映.*链上支付进入现实/);
    await page.waitForFunction(() => window.cinemaBillboardText.includes('链上支付进入现实：卡组织'));
    await shot(page, 'cinema-new-exterior');
    await page.locator('#langBtn').click();
    await summary.getByText('New', { exact: true }).waitFor();
    await page.waitForFunction(() => window.cinemaBillboardText.includes('Card payments on Arc'));

    await intro.locator('.city-primary').click();
    await settled(page, 'cinema');
    const episode = page.locator('.cinema-card[data-episode="' + latest + '"]');
    await episode.locator('.cinema-select').focus();
    await episode.getByText('New', { exact: true }).waitFor();
    await shot(page, 'cinema-new-program');
    assert.ok(Number(await page.evaluate(key => localStorage.getItem(key), LAST_CINEMA_VISIT)) >= Date.UTC(2026, 11, 11));
    await page.reload();
    await settled(page, 'cinema');
    await episode.waitFor({ state: 'attached' });
    assert.equal(await episode.getByText('New', { exact: true }).count(), 0);
  }, { cinema: { mediaBase: '/cinema-fixture', released: [latest] }, reducedMotion: 'reduce' });
}
