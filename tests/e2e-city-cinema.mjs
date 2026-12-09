import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { allEpisodes } from '../src/cinema/catalog.js';

const episode = 'ep03-usdc-mint-burn';
const media = '/cinema-fixture/' + episode;
const shots = process.env.CITY_CINEMA_SHOTS;
async function shot(page, name) {
  if (!shots) return;
  await page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }));
  await page.screenshot({ path: shots + '/' + name + '.png', animations: 'disabled' });
}

export async function testCinema(test, open, settled) {
  if (shots) mkdirSync(shots, { recursive: true });
  await test('放映厅：节目单与放映行随语言切换', async page => {
    await open(page, '?place=cinema&lang=zh');
    await settled(page, 'cinema');
    await page.evaluate(() => window.__debug.venue('cinema'));
    const cards = page.locator('.cinema-card');
    await cards.last().waitFor({ state: 'attached' });
    const checkCards = async (language, other) => {
      assert.equal(await cards.count(), allEpisodes.length);
      for (const ep of allEpisodes) {
        const card = page.locator('.cinema-card[data-episode="' + ep.slug + '"]');
        assert.equal(await card.locator('strong').textContent(), ep.title[language]);
        assert.ok(!(await card.textContent()).includes(ep.title[other]), ep.slug + ' 显示了另一语言的标题');
      }
    };
    await checkCards('zh', 'en');
    const art = cards.first().locator('.cinema-art img');
    await art.evaluate(img => img.decode());
    const zhPoster = await art.getAttribute('src');
    await page.locator('#langBtn').click();
    await checkCards('en', 'zh');
    await art.evaluate(img => img.decode());
    assert.notEqual(await art.getAttribute('src'), zhPoster);
    await open(page, '?place=map&focus=mint&lang=en');
    await settled(page, 'map');
    const row = page.getByRole('button', { name: /Episode 3.*Where does USDC/ });
    await row.waitFor();
    assert.ok(!(await row.textContent()).includes('USDC 从哪来、到哪去'));
  }, { reducedMotion: 'reduce' });

  await test('放映厅：地图入口、节目单和造币厂介绍', async (page, chunks) => {
    const requests = [];
    page.on('request', request => { if (/\.(mp4|vtt|jpg)$/.test(new URL(request.url()).pathname)) requests.push(request.url()); });
    await open(page, '?place=map&lang=zh&capture=cinema');
    await settled(page, 'map');
    const pin = page.locator('.city-pin[data-place=cinema]');
    await pin.waitFor();
    assert.equal(await page.locator('.city-pin:visible').count(), 24);
    assert.ok(![...chunks].some(path => /\/assets\/(cinema|player|poster)-/.test(path)));
    await pin.click();
    const intro = page.locator('.city-panel');
    await intro.getByRole('heading', { name: '放映厅' }).waitFor();
    await page.locator('.city-flying').waitFor({ state: 'hidden' });
    await shot(page, 'map-cinema');
    await intro.locator('.city-primary').click();
    await settled(page, 'cinema');
    const panel = page.locator('.cinema-program');
    const cards = panel.locator('.cinema-card');
    await cards.last().waitFor({ state: 'attached' });
    assert.equal(await cards.count(), 16);
    assert.equal(await page.evaluate(() => window.__debug.place().render.quality), 'high');
    await shot(page, 'interior');
    await page.setViewportSize({ width: 1280, height: 720 });
    await shot(page, 'interior-720');
    await page.setViewportSize({ width: 1440, height: 900 });
    await panel.getByRole('tab', { name: '下课以后' }).click();
    await panel.getByText('敬请期待').waitFor();
    await panel.getByRole('tab', { name: 'Arc 夜校' }).click();
    await panel.getByRole('combobox', { name: '对应场所' }).selectOption('mint');
    assert.equal(await cards.count(), 1);
    await panel.getByRole('searchbox').fill('没有这集');
    assert.equal(await cards.count(), 0);
    await panel.getByRole('searchbox').fill('Where does USDC');
    assert.equal(await cards.count(), 1);
    await cards.locator('.cinema-select').click();
    assert.equal(await page.locator('.cinema-player').count(), 0);
    assert.deepEqual(requests, []);
    await open(page, '?place=map&focus=mint&lang=zh');
    await settled(page, 'map');
    const row = intro.getByRole('button', { name: /夜校 · 第 3 集.*即将上映/ });
    await row.waitFor();
    await page.locator('.city-flying').waitFor({ state: 'hidden' });
    await shot(page, 'intro-mint');
    await row.click();
    await settled(page, 'cinema');
    const selected = panel.locator('[data-episode=' + episode + '][data-selected=true]');
    await selected.waitFor();
    await page.keyboard.press('Escape');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.place().scenes.cinema === 'disposed');
    await open(page, '?place=cinema&ep=' + episode + '&lang=zh');
    await settled(page, 'cinema');
    await selected.waitFor();
  }, { reducedMotion: 'reduce' });

  await test('放映厅：离线播放、双语字幕、渲染恢复与深链', async page => {
    const requests = [];
    const clip = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=darkgreen:s=320x180:r=24',
      '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1']);
    await page.route('**/cinema-fixture/*', async route => {
      const path = new URL(route.request().url()).pathname;
      requests.push(path);
      if (path.endsWith('.mp4')) return route.fulfill({ contentType: 'video/mp4', body: clip });
      if (path.endsWith('.vtt')) return route.fulfill({ contentType: 'text/vtt', body: 'WEBVTT\n\n00:00:00.000 --> 00:00:01.900\n' +
        (path.endsWith('.zh.vtt') ? '测试字幕' : 'Test caption') + '\n' });
      return route.fulfill({ status: 404 });
    });
    const player = page.locator('.cinema-player');
    const check = async (place, language, slug = episode, play = false) => {
      await player.waitFor();
      const ep = allEpisodes.find(item => item.slug === slug);
      assert.equal(await player.locator('h2').textContent(), ep.title[language]);
      assert.ok(!(await player.textContent()).includes(ep.title[language === 'zh' ? 'en' : 'zh']));
      assert.equal(await player.locator('video').getAttribute('src'), null);
      assert.equal(await player.locator('video track').count(), 2);
      assert.equal(await player.locator('track[default]').getAttribute('srclang'), language);
      assert.equal(await page.evaluate(() => window.__debug.place().current), place);
      assert.equal(await page.evaluate(() => window.__debug.place().renderPaused), true);
      assert.ok(requests.every(path => path.endsWith('.jpg')));
      if (play) {
        await player.getByRole('button', { name: '← 上一集' }).click();
        await player.getByRole('heading', { name: '一笔链上交易里有什么' }).waitFor();
        await player.getByRole('button', { name: '下一集 →' }).click();
        await player.getByRole('heading', { name: 'USDC 从哪来、到哪去' }).waitFor();
        assert.ok(requests.every(path => path.endsWith('.jpg')));
        await shot(page, 'player');
        await player.getByRole('button', { name: '播放', exact: true }).click();
        await page.waitForFunction(() => document.querySelector('.cinema-player video')?.currentTime > 0);
        assert.ok(requests.includes(media + '.mp4'));
        await page.waitForFunction(() => document.querySelector('track[default]')?.readyState === 2);
        assert.ok(requests.includes(media + '.zh.vtt'));
        await player.locator('video').evaluate(video => {
          video.textTracks[0].mode = 'disabled';
          video.textTracks[1].mode = 'showing';
        });
        await page.waitForFunction(() => document.querySelector('track[srclang=en]')?.readyState === 2);
        assert.ok(requests.includes(media + '.en.vtt'));
        await page.waitForFunction(() => document.querySelector('.cinema-player video')?.ended);
      }
      await page.keyboard.press('Escape');
      await player.waitFor({ state: 'detached' });
      assert.equal(await page.evaluate(() => window.__debug.place().renderPaused), false);
      assert.equal(await page.evaluate(() => window.__debug.place().current), place);
      requests.length = 0;
    };
    await open(page, '?place=cinema&ep=' + episode + '&lang=en');
    await settled(page, 'map');
    await check('map', 'en');
    await open(page, '?place=map&focus=mint&lang=zh');
    await settled(page, 'map');
    await page.locator('.city-panel').getByRole('button', { name: /▶.*夜校 · 第 3 集/ }).click();
    await check('map', 'zh');
    await open(page, '?place=mint&lang=zh');
    await settled(page, 'mint');
    await page.getByRole('button', { name: '看讲解' }).click();
    await check('mint', 'zh');
    await open(page, '?place=stadium&lang=zh');
    await settled(page, 'stadium');
    await page.getByRole('button', { name: '看讲解' }).click();
    await check('stadium', 'zh', 'ep02-transaction');
    await open(page, '?place=cinema&lang=zh');
    await settled(page, 'cinema');
    await page.locator('[data-episode=' + episode + '] .cinema-select').click();
    await check('cinema', 'zh', episode, true);
    await page.locator('[data-episode=' + episode + ']').getByText('已看过', { exact: true }).waitFor();
  }, { reducedMotion: 'reduce', cinema: { mediaBase: '/cinema-fixture', released: ['ep02-transaction', episode] } });
}
