import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { LAST_CINEMA_VISIT } from '../src/cinema/releases.js';

const shots = process.env.CITY_AMBIENT_SHOTS;
const shot = (page, name) => shots && page.screenshot({ path: shots + '/' + name + '.png' });
const camera = page => page.evaluate(() => window.__debug.place().camera);
const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));

export async function testAmbientMode(test, open, settled, lighthouseMock) {
  if (shots) mkdirSync(shots, { recursive: true });
  await test('夜景模式：首次提示在查地址提示结束后出现，点击即进入且只显示一次', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const guide = page.locator('.city-onboard');
    const hint = page.locator('.city-ambient-hint');
    const toggle = page.getByRole('button', { name: '夜景', exact: true });
    assert.equal(await toggle.getAttribute('title'), '夜景（N）');
    assert.equal(await toggle.locator('.city-ambient-icon').count(), 1);
    assert.match(await page.locator('.city-controls-hint').textContent(), /夜景（N）/);
    await guide.waitFor();
    for (let step = 0; step < 3; step++) await guide.getByRole('button', { name: '下一步' }).click();
    await guide.getByText(/点右上角查地址/).waitFor();
    assert.equal(await hint.isVisible(), false);
    await guide.getByRole('button', { name: '知道了' }).click();
    await hint.waitFor({ timeout: 3500 });
    const position = await hint.boundingBox();
    const anchor = await toggle.boundingBox();
    assert.ok(position.x <= anchor.x + anchor.width && position.x + position.width >= anchor.x);
    assert.ok(position.y >= anchor.y + anchor.height && position.y - anchor.y - anchor.height < 28);
    await shot(page, 'night-hint');
    await hint.getByRole('button', { name: /试试夜景.*按 N/ }).click();
    await page.locator('.city-ambient-overlay').waitFor();
    await page.keyboard.press('Escape');
    await page.reload();
    await settled(page, 'map');
    await toggle.waitFor();
    assert.equal(await hint.isVisible(), false);
  }, { skipCityHints: false, reducedMotion: 'reduce' });

  await test('夜景模式：提示可关闭或在八秒后消失，使用快捷键后本机记住', async page => {
    await page.clock.install();
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('show-guide')) localStorage.setItem('arc-city-hints', 'seen');
    });
    await open(page, '?place=map&lang=en');
    await settled(page, 'map');
    const hint = page.locator('.city-ambient-hint');
    const toggle = page.getByRole('button', { name: 'Night mode', exact: true });
    const overlay = page.locator('.city-ambient-overlay');
    const reset = () => page.evaluate(() => localStorage.removeItem('arc-city-ambient-seen'));
    const reload = async () => {
      await page.reload();
      await settled(page, 'map');
      await toggle.waitFor();
    };
    await hint.getByRole('button', { name: /Try night mode.*Press N/ }).waitFor({ timeout: 3500 });
    await hint.getByRole('button', { name: 'Dismiss night mode tip' }).click();
    await hint.waitFor({ state: 'hidden' });
    await reload();
    assert.equal(await hint.isVisible(), false);
    await reset();
    await reload();
    await hint.waitFor({ timeout: 3500 });
    await page.clock.fastForward(8100);
    await hint.waitFor({ state: 'hidden', timeout: 2000 });
    await reload();
    assert.equal(await hint.isVisible(), false);
    await reset();
    await page.evaluate(() => {
      sessionStorage.setItem('show-guide', '1');
      localStorage.removeItem('arc-city-hints');
    });
    await reload();
    const guide = page.locator('.city-onboard');
    await guide.waitFor();
    await page.keyboard.press('n');
    await overlay.waitFor();
    await page.keyboard.press('Escape');
    for (let step = 0; step < 3; step++) await guide.getByRole('button', { name: 'Next' }).click();
    await guide.getByRole('button', { name: 'Got it' }).click();
    await guide.waitFor({ state: 'hidden' });
    assert.equal(await hint.isVisible(), false);
    assert.equal(await page.evaluate(() => localStorage.getItem('arc-city-ambient-seen')), 'seen');
  }, { skipCityHints: false, reducedMotion: 'reduce' });

  await test('夜景模式：场所和城区字幕淡出，名称标注让开画面中心', async page => {
    await open(page, '?place=map&focus=cinema&lang=zh');
    await settled(page, 'map');
    await page.keyboard.press('n');
    const labels = page.locator('.city-ambient-labels .city-pin:visible');
    const cinema = labels.filter({ hasText: '放映厅' });
    await cinema.and(page.locator('.city-ambient-current')).waitFor({ timeout: 3500 });
    assert.equal(await cinema.textContent(), '放映厅');
    assert.equal(await labels.filter({ hasText: '跨链桥' }).count(), 0, '近景收起远处建筑和场所标注');
    assert.ok(await labels.evaluateAll(nodes => nodes.every(node => {
      const box = node.getBoundingClientRect();
      return getComputedStyle(node).pointerEvents === 'none' &&
        (box.right <= innerWidth * .36 || box.left >= innerWidth * .64 ||
         box.bottom <= innerHeight * .41 || box.top >= innerHeight * .59);
    })), '场所标注避让中心');
    await shot(page, 'night-place');
    await cinema.and(page.locator('.city-ambient-current')).waitFor({ state: 'hidden', timeout: 6500 });
    assert.ok(await cinema.isVisible(), '强调结束后仍保留标注');
    await page.keyboard.press('Escape');
    await page.locator('#langBtn').click();
    await page.keyboard.press('n');
    await labels.filter({ hasText: 'Screening Room' }).waitFor();
  }, { reducedMotion: 'reduce' });

  await test('夜景模式：场所胶囊与城区大字沿用地图组件', async page => {
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    await page.keyboard.press('n');
    await page.locator('.city-ambient-labels .city-district:visible').first().waitFor({ timeout: 3500 });
    const shapes = await page.evaluate(() => {
      function style(node) {
        const css = getComputedStyle(node);
        const dot = node.querySelector('span');
        return {
          markup: [...node.children].map(child => [child.tagName, child.className]),
          font: css.font, padding: css.padding, borderRadius: css.borderRadius,
          background: css.backgroundColor, spacing: css.letterSpacing,
          dot: dot && getComputedStyle(dot, '::before').backgroundColor,
        };
      }
      const overview = document.querySelector('.city-hud .city-labels');
      const night = document.querySelector('.city-ambient-labels');
      const find = (layer, selector) => style(layer.querySelector(selector));
      return {
        map: ['[data-place="stadium"]', '.city-district'].map(selector => find(overview, selector)),
        night: ['[data-place="stadium"]', '.city-district'].map(selector => find(night, selector)),
        inert: night.inert, caption: Boolean(document.querySelector('.city-ambient-caption')),
      };
    });
    assert.deepEqual(shapes.night, shapes.map);
    assert.ok(shapes.inert, '夜景标注不可点击或聚焦');
    assert.equal(shapes.caption, false);
  }, { reducedMotion: 'reduce' });

  await test('夜景模式：导览飞行中按 N，夜景内可点导览并恢复原地图', async page => {
    await open(page, '?place=map&focus=cinema&lang=zh');
    await settled(page, 'map');
    const panel = page.locator('.city-panel');
    const room = panel.getByRole('heading', { name: '放映厅', exact: true });
    const stadium = panel.getByRole('heading', { name: '中央体育场', exact: true });
    const tour = page.locator('.city-tour');
    const overlay = page.locator('.city-ambient-overlay');
    await room.waitFor();
    const before = await camera(page);

    await tour.click();
    assert.match(await tour.textContent(), /停止导览/);
    assert.ok(await page.locator('#city-ambient-toggle').isEnabled());
    await page.keyboard.press('n');
    await overlay.waitFor();
    assert.match(await tour.textContent(), /^导览/);
    assert.equal(await panel.isVisible(), false);
    await page.keyboard.press('Escape');
    await room.waitFor();
    assert.ok(distance(before, await camera(page)) < .05, '退出夜景恢复导览前的地图机位');
    assert.equal(await page.locator('.city-flying').count(), 0, '已取消的导览飞行不会恢复');

    await tour.click();
    await stadium.waitFor();
    await page.getByRole('button', { name: '夜景', exact: true }).click();
    await overlay.waitFor();
    await page.mouse.move(400, 250);
    await overlay.getByRole('button', { name: /^导览/ }).click();
    await overlay.waitFor({ state: 'detached' });
    await page.waitForFunction(() => !document.fullscreenElement);
    assert.match(await tour.textContent(), /停止导览/);
    await stadium.waitFor();
    await tour.click();
    await room.waitFor();
    assert.ok(distance(before, await camera(page)) < .05, '停止导览仍按原行为返回地图焦点');
    assert.equal(new URL(page.url()).searchParams.get('focus'), 'cinema');
  });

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
    assert.equal(await page.locator('.city-hud .city-labels').isVisible(), false);
    await page.waitForFunction(before => {
      const position = window.__debug.place().camera;
      return Math.hypot(...position.map((value, i) => value - before[i])) > 300;
    }, before);
    await exit.waitFor({ state: 'hidden' });
    if (shots) {
      await page.locator('.city-ambient-current:visible').waitFor();
      await page.waitForTimeout(500);
    }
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
    const pin = page.locator('.city-ambient-labels .city-pin[data-place="sea"]');
    const amount = pin.getByText('2,500,000 USDC', { exact: true });
    await amount.waitFor();
    assert.match(await pin.textContent(), /外海.*2,500,000 USDC/);
    await page.waitForFunction(() => {
      const [x, , z] = window.__debug.place().camera;
      return x > 1600 && z < -1450;
    });
    const atWhale = await camera(page);
    assert.ok(distance(before, atWhale) > 500, '镜头切到港口外的实际落点');
    if (shots) await page.waitForTimeout(1200);
    await shot(page, 'night-whale');
    await amount.waitFor({ state: 'hidden' });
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
