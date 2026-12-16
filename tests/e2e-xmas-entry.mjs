import assert from 'node:assert/strict';

const id = 'xmas-house', date = '&season-date=2026-12-10T12:00:00';
const overlay = '[data-house-loading]';
const houseChunk = /\/assets\/house-[\w-]+\.js$/;
const panel = '.city-panel';

export async function xmasEntryScenarios({ test, open, settled, screenshot, escape }) {
  for (const [language, title, enter] of [
    ['en', 'The Christmas Tree', 'Step inside'],
    ['zh', '圣诞树与小屋', '进屋过节'],
  ]) {
    await test('节日季 进屋近景和加载画面 ' + language, async page => {
      page.on('console', message => {
        if (message.text().includes('场所加载失败')) console.error(message.text());
      });
      await page.addInitScript(() => localStorage.setItem('arc-city-ambient-seen', 'seen'));
      await open(page, '?place=map&lang=' + language + date);
      await page.locator('#city-boot[data-phase=ready]').waitFor({ state: 'attached' });
      await page.locator('#city-house-entry:enabled').waitFor();
      if (language === 'en') {
        await page.evaluate(() => window.__debug.xmasView([694, 69, -276], [632, 52, -386]));
        const { width, height } = page.viewportSize();
        await page.mouse.click(width / 2, height / 2);
      } else {
        await page.addInitScript(() => localStorage.setItem('arc.home', 'stadium'));
        await open(page, '?focus=xmas-house&lang=zh' + date);
      }
      const heading = page.locator(panel).getByRole('heading', { name: title });
      await heading.waitFor();
      assert.equal(new URL(page.url()).searchParams.get('focus'), id);
      assert.equal(await page.locator(panel + ' .city-intro dt').count(), 2);
      assert.equal(await page.locator(panel + ' .story-art').count(), 1, '近景面板顶部有 28 号插画');
      assert.equal(await page.locator(panel + ' button').filter({ hasText: language === 'zh' ? '炉边模式' : 'Fireside' }).count(), 0, '面板只留进屋一个入口');
      assert.equal(await page.locator('.city-ambient-actions button').filter({ hasText: language === 'zh' ? '炉边模式' : 'Fireside' }).count(), 0, '城里不再单独放炉边模式');
      await screenshot(page, 'xmas-entry-focus-' + language);
      if (language === 'en') {
        await escape(page);
        await heading.waitFor({ state: 'hidden' });
        assert.ok(!new URL(page.url()).searchParams.has('focus'));
        await page.goBack();
        await heading.waitFor();
      }
      let allowChunk;
      const release = new Promise(resolve => { allowChunk = resolve; });
      await page.route(houseChunk, async route => {
        await release;
        return route.continue();
      });
      try {
        // 用真实点击派发绕过悬停预取，截取资源尚未返回时的第一阶段。
        await page.locator(panel).getByRole('button', { name: enter }).evaluate(button => button.click());
        await page.locator(overlay + '[data-stage=modules]').waitFor();
        await screenshot(page, 'xmas-entry-loading-modules-' + language, 'allow');
      } finally {
        allowChunk();
      }
      await page.locator(overlay + '[data-stage=shaders]').waitFor();
      await screenshot(page, 'xmas-entry-loading-shaders-' + language, 'allow');
      try { await settled(page, id); }
      catch (error) {
        console.error(await page.evaluate(() => ({
          stage: document.querySelector('[data-house-loading]')?.dataset.stage,
          marks: performance.getEntriesByType('mark').filter(entry => entry.name.startsWith('xmas-entry:')).map(entry => [entry.name, Math.round(entry.startTime)]),
        })));
        throw error;
      }
      await page.locator(overlay).waitFor({ state: 'detached' });
      await page.locator('.house-ui[data-station="0"]').waitFor();
      if (language === 'en') await screenshot(page, 'xmas-entry-first-frame');
      await page.locator('[data-house=exit]').click();
      await settled(page, 'map');
      await page.locator(overlay).waitFor({ state: 'detached' });
      await heading.waitFor();
      if (language === 'en') {
        await page.locator(panel).getByRole('button', { name: enter }).click();
        await settled(page, id);
        // 炉边模式改为屋里壁炉站点的按钮。
        await page.keyboard.press('2');
        await page.locator('[data-house=fire]').click();
        await page.locator('.house-ui[data-station="6"]').waitFor();
        await page.evaluate(() => window.__debug.season('2027-01-07T00:00:01'));
        await settled(page, 'map');
        await heading.waitFor({ state: 'hidden' });
        assert.ok(!new URL(page.url()).searchParams.has('focus'));
      }
    });
  }

  await test('节日季 总览点圣诞树名签或树身飞到近景', async page => {
    await page.addInitScript(() => localStorage.setItem('arc-city-ambient-seen', 'seen'));
    await open(page, '?place=map&lang=zh' + date);
    await page.locator('#city-boot[data-phase=ready]').waitFor({ state: 'attached' });
    const heading = page.locator(panel).getByRole('heading', { name: '圣诞树与小屋' });
    const label = page.locator('.xmas-tree-label');
    await label.waitFor({ state: 'visible' });
    // 右侧的新手引导卡会盖住总览里的大树，先收起。
    const guide = page.getByRole('button', { name: '知道了' });
    if (await guide.isVisible()) await guide.click();
    await page.waitForTimeout(1500);
    // 总览里大树只有十来个像素宽，点名签正下方的树身也要命中。
    const box = await label.boundingBox();
    // 树脚的“树下的礼物”名签紧挨树身，临时让所有名签不接指针，只测场景拾取。
    const pins = await page.addStyleTag({ content: '.city-pin{pointer-events:none!important}' });
    await page.mouse.click(box.x + box.width / 2, box.y + box.height + 14);
    await heading.waitFor();
    assert.equal(new URL(page.url()).searchParams.get('focus'), id, '远看点树身也能飞到近景');
    await escape(page);
    await heading.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => window.__debug.place().route.focus == null);
    await pins.evaluate(node => node.remove());
    await label.waitFor({ state: 'visible' });
    await label.click();
    await heading.waitFor();
    assert.equal(new URL(page.url()).searchParams.get('focus'), id, '名签与其他场所一样飞到近景');
  });

  await test('节日季 进屋近景插画沿用场所插画', async page => {
    // 节日近景面板直接使用正式的 28 号插画。
    await open(page, '?place=map&focus=xmas-house&lang=en' + date);
    const art = page.locator(panel + ' .story-art');
    await art.waitFor();
    await page.waitForFunction(() => document.querySelector('.city-panel .story-art img')?.naturalWidth === 720);
    assert.match(await art.locator('img').getAttribute('src'), /28-Christmas-House-720\.webp$/);
    await art.click();
    await page.waitForFunction(() => document.querySelector('.story-lightbox img')?.naturalWidth === 1800);
    await escape(page);
    await art.waitFor();
  }, { reducedMotion: 'reduce' });

  await test('节日季 进屋等待资源时按 Esc 恢复城市绘制', async page => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route(houseChunk, async route => {
      await gate;
      return route.continue();
    });
    try {
      await open(page, '?place=map' + date);
      await page.locator('#city-house-entry').evaluate(button => button.click());
      await page.locator(overlay).waitFor();
      await page.waitForFunction(() => window.__debug.place().renderPaused);
      await escape(page);
      await page.locator(overlay).waitFor({ state: 'detached' });
      assert.equal(await page.evaluate(() => window.__debug.place().renderPaused), false);
      await settled(page, 'map');
    } finally {
      release();
    }
  }, { reducedMotion: 'reduce' });

  await test('节日季 进屋资源失败可回城，关季后忽略近景', async page => {
    await page.route(houseChunk, route => route.abort('failed'));
    await open(page, '?place=map&lang=en' + date);
    await page.locator('#city-house-entry').click();
    const failed = page.locator(overlay + '[data-stage=error]');
    assert.match(await failed.getByRole('status').innerText(), /couldn’t open/);
    await failed.getByRole('button', { name: 'Return to the city' }).click();
    await settled(page, 'map');
    await page.locator(overlay).waitFor({ state: 'detached' });
    await open(page, '?place=map&focus=xmas-house&season-date=2026-11-20T12:00:00');
    await page.locator('#city-boot[data-phase=ready]').waitFor({ state: 'attached' });
    await settled(page, 'map');
    assert.ok(!await page.locator(panel).isVisible());
    assert.equal(await page.locator('#city-house-entry').count(), 0);
  }, { reducedMotion: 'reduce' });
}
