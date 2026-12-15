import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { allEpisodes, episodesIn, series } from '../src/cinema/catalog.js';

const episode = 'ep03-usdc-mint-burn';
const afterClass = 'after-class-ep01-here';
const afterClassEp2 = 'after-class-ep02-click';
const afterClassEp3 = 'after-class-ep03-stamp';
const afterClassEp4 = 'after-class-ep04-rename';
const media = `/cinema-fixture/${episode}/${episode}`;
const shots = process.env.CITY_CINEMA_SHOTS;
const screeningShots = process.env.CITY_SCREENING_SHOTS;
async function shot(page, name) {
  if (!shots) return;
  await page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }));
  await page.screenshot({ path: shots + '/' + name + '.png', animations: 'disabled' });
}

export async function testCinema(test, open, settled) {
  const run = (name, scenario, options) => test(name, (page, ...args) => {
    page.setDefaultTimeout(15_000);
    return scenario(page, ...args);
  }, options);
  if (shots) mkdirSync(shots, { recursive: true });
  await run('放映厅：节目单与放映行随语言切换', async page => {
    await open(page, '?place=cinema&lang=zh');
    await settled(page, 'cinema');
    assert.equal(await page.title(), 'Screening Room · Night City');
    await page.evaluate(() => window.__debug.venue('cinema'));
    const cards = page.locator('.cinema-card');
    await cards.last().waitFor({ state: 'attached' });
    const checkCards = async (language, other) => {
      const nightSchool = episodesIn(series[0]);
      assert.equal(await cards.count(), nightSchool.length);
      for (const ep of nightSchool) {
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
    assert.equal(await page.title(), 'Screening Room · Night City');
    await art.evaluate(img => img.decode());
    assert.notEqual(await art.getAttribute('src'), zhPoster);
    await open(page, '?place=map&focus=mint&lang=en');
    await settled(page, 'map');
    const fullLabel = 'Night School · Episode 3 · Where does USDC come from? · Coming soon';
    const row = page.getByRole('button', { name: fullLabel, exact: true });
    await row.waitFor();
    assert.equal(await row.getAttribute('title'), fullLabel);
    assert.deepEqual(await row.locator(':scope > *').allTextContents(), ['○', 'Night School E3', 'Soon']);
  }, { reducedMotion: 'reduce' });

  await run('放映厅：地图入口、节目单和造币厂介绍', async (page, chunks) => {
    const requests = [];
    page.on('request', request => { if (/\.(mp4|vtt|jpg)$/.test(new URL(request.url()).pathname)) requests.push(request.url()); });
    await open(page, '?place=map&lang=zh&capture=cinema&season-date=2026-12-15T12:00:00');
    await settled(page, 'map');
    assert.equal(await page.title(), 'Night City · built on Arc');
    const favicon = await page.locator('link[rel=icon][type="image/svg+xml"]').evaluate(link => link.href);
    assert.equal(new URL(favicon).pathname, '/favicon.svg');
    const iconResponse = await page.request.get(favicon);
    assert.ok(iconResponse.ok());
    assert.match(iconResponse.headers()['content-type'], /^image\/svg\+xml\b/);
    // 城市品牌徽标内联显示，品牌区无需加载图像。
    assert.equal(await page.locator('.city-brand img, #brand h1 img, .city-boot-brand img').count(), 0);
    await page.locator('.city-brand').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.city-brand h1').textContent(), 'NIGHT CITY');
    await shot(page, 'map-overview');
    const pin = page.locator('.city-pin[data-place=cinema]');
    await pin.waitFor();
    assert.equal(await page.locator('.city-pin[data-place]:visible').count(), 24);
    await page.locator('.xmas-tree-label').waitFor({ state: 'visible' });
    await page.locator('.xmas-star-label').waitFor({ state: 'visible' });
    assert.ok(![...chunks].some(path => /\/assets\/(cinema|player|poster)-/.test(path)));
    await pin.click();
    const intro = page.locator('.city-panel');
    await intro.getByRole('heading', { name: '放映厅' }).waitFor();
    await page.locator('.city-flying').waitFor({ state: 'hidden' });
    await intro.locator('.city-primary').click();
    await settled(page, 'cinema');
    assert.equal(await page.title(), 'Screening Room · Night City');
    const panel = page.locator('.cinema-program');
    const cards = panel.locator('.cinema-card');
    await cards.last().waitFor({ state: 'attached' });
    assert.equal(await cards.count(), 16);
    assert.equal(await page.evaluate(() => window.__debug.place().render.quality), 'high');
    console.log('放映厅入场绘制', await page.evaluate(() => {
      const { calls, triangles } = window.__debug.place().render;
      return { calls, triangles };
    }));
    await panel.getByRole('tab', { name: '下课以后' }).click();
    await panel.locator('.cinema-card[data-episode=' + afterClass + ']').waitFor();
    const ep2 = panel.locator('.cinema-card[data-episode=' + afterClassEp2 + ']');
    await ep2.getByText('第 2 集 · 1:24', { exact: true }).waitFor();
    assert.equal(await ep2.locator('strong').textContent(), '点一下就好');
    const ep3 = panel.locator('.cinema-card[data-episode=' + afterClassEp3 + ']');
    await ep3.getByText('第 3 集 · 1:21', { exact: true }).waitFor();
    assert.equal(await ep3.locator('strong').textContent(), '收到了吗？');
    const ep4 = panel.locator('.cinema-card[data-episode=' + afterClassEp4 + ']');
    await ep4.getByText('第 4 集 · 1:11', { exact: true }).waitFor();
    assert.equal(await ep4.locator('strong').textContent(), '这次一定——');
    assert.equal(await cards.count(), 4);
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
    assert.deepEqual(await row.locator(':scope > *').allTextContents(), ['○', '夜校 E3', '即将上映']);
    await page.locator('.city-flying').waitFor({ state: 'hidden' });
    await row.click();
    await settled(page, 'cinema');
    const selected = panel.locator('[data-episode=' + episode + '][data-selected=true]');
    await selected.waitFor();
    await page.keyboard.press('Escape');
    await settled(page, 'map');
    assert.equal(await page.title(), 'Night City · built on Arc');
    await page.waitForFunction(() => window.__debug.place().scenes.cinema === 'disposed');
    await open(page, '?place=cinema&ep=' + episode + '&lang=zh');
    await settled(page, 'cinema');
    await selected.waitFor();
  }, { reducedMotion: 'reduce' });

  await run('放映厅：选中下课以后第 1 集后点击才加载视频', async page => {
    const videos = [];
    await page.route('**/cinema-fixture/**', route => route.fulfill({ status: 404 }));
    page.on('request', request => {
      if (new URL(request.url()).pathname.endsWith('.mp4')) videos.push(request.url());
    });
    await open(page, '?place=cinema&lang=zh');
    await settled(page, 'cinema');
    const panel = page.locator('.cinema-program');
    await panel.getByRole('tab', { name: '下课以后' }).click();
    const card = panel.locator('.cinema-card[data-episode=' + afterClass + ']');
    await card.getByText('第 1 集 · 1:27', { exact: true }).waitFor();
    assert.equal(await card.locator('strong').textContent(), '到！');
    await card.locator('.cinema-select').click();
    assert.equal(await card.getAttribute('data-selected'), 'true');
    await page.getByRole('button', { name: '播放', exact: true }).waitFor();
    const video = page.locator('.cinema-screen-video');
    assert.equal(await video.getAttribute('preload'), 'none');
    assert.equal(await video.getAttribute('src'), null);
    assert.deepEqual(videos, []);
  }, { reducedMotion: 'reduce', cinema: { mediaBase: '/cinema-fixture', released: [afterClass] } });

  const cinema = { mediaBase: '/cinema-fixture', released: ['ep02-transaction', episode] };
  await run('放映：场所介绍卡与悬停卡的双语单行胶囊', async page => {
    if (screeningShots) mkdirSync(screeningShots, { recursive: true });
    const checkCapsules = async (card, name, count) => {
      const buttons = card.locator('.city-cinema-episode');
      await buttons.first().waitFor();
      assert.equal(await buttons.count(), count, name);
      const rows = await buttons.evaluateAll(items => items.map(button => {
        const bounds = button.getBoundingClientRect();
        const parts = [...button.children];
        return {
          height: bounds.height,
          singleLine: parts.length === 3 && parts.every(part => {
            const rect = part.getBoundingClientRect();
            return Math.abs((rect.top + rect.bottom) / 2 - (bounds.top + bounds.bottom) / 2) < 1;
          }),
          statusFits: [...button.querySelectorAll('.city-cinema-soon')].every(status =>
            status.scrollWidth === status.clientWidth && status.getBoundingClientRect().right <= bounds.right),
        };
      }));
      for (const row of rows) assert.ok(row.height >= 26 && row.height <= 28 && row.singleLine && row.statusFits, name + ' ' + JSON.stringify(row));
      if (screeningShots) await page.screenshot({ path: `${screeningShots}/${name}.png`, animations: 'disabled' });
    };
    assert.deepEqual(page.viewportSize(), { width: 1440, height: 900 });
    for (const language of ['zh', 'en']) {
      for (const [id, number] of [['stadium', 2], ['arcade', 6], ['council', 1]]) {
        await open(page, `?place=map&focus=${id}&lang=${language}`);
        await settled(page, 'map');
        const panel = page.locator('.city-panel');
        await panel.locator('.city-cinema-name').getByText(`${language === 'zh' ? '夜校' : 'Night School'} E${number}`, { exact: true }).waitFor();
        const art = panel.locator('.story-art img');
        if (await art.count()) await art.evaluate(img => img.decode());
        await checkCapsules(panel, `${language}-${id}`, 1);
      }
    }
    await open(page, '?place=map&lang=en');
    await settled(page, 'map');
    await page.locator('.city-pin[data-place=vending]').hover();
    const hover = page.locator('.city-hover');
    assert.equal(await hover.getByRole('button', { name: /Coming soon/, disabled: true }).count(), 1);
    await checkCapsules(hover, 'en-hover-vending', 2);
  }, { reducedMotion: 'reduce', cinema: { mediaBase: '/cinema-fixture', released: ['ep01-arc-basics', 'ep02-transaction', afterClass] } });

  await run('放映厅：地图悬停播放与未上映状态', async page => {
    await serveMedia(page);
    await open(page, '?place=map&lang=zh');
    await settled(page, 'map');
    const card = page.locator('.city-hover');
    const pin = id => page.locator('.city-pin[data-place=' + id + ']');
    await pin('vending').hover();
    assert.deepEqual(await card.locator('dt').allTextContents(), ['这是什么', '放映']);
    assert.equal(await card.getByRole('button', { name: /即将上映/ }).count(), 2);
    assert.equal(await card.getByRole('button', { name: /即将上映/, disabled: true }).count(), 2);
    await page.mouse.move(5, 440);
    await card.waitFor({ state: 'hidden' });

    await pin('mint').hover();
    const screening = card.getByRole('button', { name: /▶.*第 3 集/ });
    // 从标注移动到按钮上，停留超过宽限时间后仍能点击。
    await screening.hover();
    await page.waitForTimeout(350);
    await screening.click();
    const player = page.locator('.cinema-player');
    await player.getByRole('heading', { name: 'USDC 从哪来、到哪去' }).waitFor();
    await page.waitForFunction(() => document.querySelector('.cinema-player video')?.currentTime > 0);
    await page.keyboard.press('Escape');
    await player.waitFor({ state: 'detached' });
  }, { reducedMotion: 'reduce', cinema });

  await run('放映厅：巨幕离线播放、字幕、全屏与深链', async page => {
    const requests = await serveMedia(page);
    await page.addInitScript(() => {
      const upload = WebGL2RenderingContext.prototype.texSubImage2D;
      window.videoUploads = 0;
      WebGL2RenderingContext.prototype.texSubImage2D = function (...args) {
        if (args.at(-1) instanceof HTMLVideoElement) window.videoUploads++;
        return upload.apply(this, args);
      };
    });
    await open(page, '?place=cinema&ep=' + episode + '&lang=zh&capture=cinema');
    await settled(page, 'cinema');
    const selected = page.locator('.cinema-card[data-selected=true]');
    assert.equal(await selected.getAttribute('data-episode'), episode);
    const panel = page.locator('.cinema-program');
    const play = page.getByRole('button', { name: '播放', exact: true });
    const video = page.locator('.cinema-screen-video');
    const controls = page.locator('.cinema-screen-controls');
    const captions = page.locator('.cinema-screen-captions');
    await play.waitFor();
    assert.equal(await video.getAttribute('src'), null);
    assert.equal(await video.getAttribute('preload'), 'none');
    assert.equal(await video.getAttribute('crossorigin'), 'anonymous');
    assert.notEqual(await video.getAttribute('playsinline'), null);
    assert.ok(requests.every(path => path.endsWith('.jpg')));
    await page.waitForFunction(() => window.__debug.place().render.calls > 0);
    const defaultCamera = await page.evaluate(() => window.__debug.place().camera);
    await play.click();
    await panel.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: '节目单', exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelector('.cinema-screen-video')?.currentTime > 0);
    await page.waitForFunction(z => window.__debug.place().camera[2] < z - 1, defaultCamera[2]);
    await page.waitForFunction(() => window.__debug.cinema?.().hosts === 'hidden');
    const frame = await page.evaluate(() => window.__debug.place());
    assert.equal(frame.renderPaused, false);
    assert.ok(frame.render.calls > 20 && frame.render.triangles > 50_000);
    assert.ok(requests.includes(media + '.mp4'));
    await page.waitForFunction(() => window.videoUploads > 2);
    const uploads = await page.evaluate(() => window.videoUploads);
    await page.waitForFunction(count => window.videoUploads > count, uploads);
    assert.equal(await page.evaluate(() => window.__debug.audio().screening), true);
    await captions.getByText('测试字幕', { exact: true }).waitFor();
    await controls.getByRole('button', { name: '暂停', exact: true }).click();
    assert.equal(await video.evaluate(node => node.paused), true);
    assert.equal(await page.evaluate(() => window.__debug.cinema().hosts), 'hidden');
    assert.equal(await panel.isVisible(), false);
    await controls.getByRole('button', { name: '播放', exact: true }).click();
    assert.equal(await video.evaluate(node => node.textTracks[0].mode), 'hidden');
    await controls.getByRole('combobox', { name: '字幕', exact: true }).selectOption('en');
    await captions.getByText('Test caption', { exact: true }).waitFor();
    assert.ok(requests.includes(media + '.en.vtt'));
    await controls.getByRole('combobox', { name: '字幕', exact: true }).selectOption('off');
    await captions.waitFor({ state: 'hidden' });
    await controls.getByRole('combobox', { name: '字幕', exact: true }).selectOption('zh');
    await page.locator('#langBtn').evaluate(button => button.click());
    await captions.getByText('Test caption', { exact: true }).waitFor();
    assert.equal(await controls.getByRole('combobox', { name: 'Captions', exact: true }).inputValue(), 'en');
    await page.mouse.move(100, 420);
    await page.waitForFunction(() => document.querySelector('.cinema-screen-controls').hasAttribute('data-idle'));
    await page.mouse.move(105, 420);
    assert.equal(await controls.getAttribute('data-idle'), null);
    await controls.getByRole('button', { name: 'Fullscreen', exact: true }).click();
    await page.waitForFunction(() => document.fullscreenElement === document.querySelector('.cinema-screen-video'));
    const progress = await video.evaluate(node => { window.screeningVideo = node; return node.currentTime; });
    await page.keyboard.press('Escape');
    // 无头 Chromium 有时只把 Esc 投递给页面。此时补上浏览器的默认动作。
    await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
    await page.waitForFunction(() => !document.fullscreenElement);
    assert.equal(await video.evaluate(node => window.screeningVideo === node), true);
    assert.ok(await video.evaluate(node => node.currentTime) >= progress);
    assert.equal(await page.evaluate(() => window.__debug.place().current), 'cinema');
    assert.notEqual(await video.getAttribute('src'), null);
    await page.mouse.move(110, 420);
    await controls.getByRole('button', { name: 'Previous', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.cinema-screen-video')?.src.includes('ep02-transaction'));
    await controls.getByRole('button', { name: 'Next', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.cinema-screen-video')?.src.includes('ep03-usdc-mint-burn'));
    await page.waitForFunction(() => {
      const node = document.querySelector('.cinema-screen-video');
      return node.currentSrc === node.src && node.currentTime > 0 && !node.paused;
    });
    await video.evaluate(node => { node.playbackRate = 4; });
    await page.waitForFunction(() => document.querySelector('.cinema-screen-video')?.ended);
    assert.equal(await panel.isVisible(), false);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor();
    await page.evaluate(() => document.activeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', repeat: true, bubbles: true })));
    assert.equal(await page.evaluate(() => window.__debug.place().current), 'cinema');
    assert.equal(await video.getAttribute('src'), null);
    assert.equal(await video.evaluate(node => [...node.querySelectorAll('track')].every(track => !track.hasAttribute('src'))), true);
    assert.equal(await page.evaluate(() => window.__debug.audio().screening), false);
    await page.waitForFunction(() => window.__debug.cinema?.().hosts === 'stage');
    await page.waitForFunction(z => Math.abs(window.__debug.place().camera[2] - z) < .01, defaultCamera[2])
      .catch(async error => {
        const { camera, renderPaused, render } = await page.evaluate(() => window.__debug.place());
        throw new Error('默认机位与停止后的状态：' + JSON.stringify({ defaultCamera, camera, renderPaused, render }), { cause: error });
      });
    assert.equal(await panel.isVisible(), false);
    await page.getByRole('button', { name: 'Program', exact: true }).click();
    await selected.getByText('Watched', { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.place().scenes.cinema === 'disposed');
    assert.equal(await video.count(), 0);
  }, { cinema });

  await run('放映厅：无 WebGL 时使用原播放层', async page => {
    await page.addInitScript(() => sessionStorage.setItem('arc-music', '0'));
    const requests = await serveMedia(page);
    await open(page, '?place=cinema&ep=' + episode + '&lang=en&season-date=2026-12-15');
    await settled(page, 'cinema');
    await page.locator('.cinema-advent').waitFor();
    // 无三维渲染时不提供跳往小屋的频道，原有视频仍可播放。
    assert.equal(await page.locator('.cinema-yule-channel,.house-ui').count(), 0);
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    const player = page.locator('.cinema-player');
    await player.waitFor();
    assert.equal(await player.locator('h2').textContent(), allEpisodes[2].title.en);
    assert.equal(await player.locator('video').getAttribute('src'), null);
    assert.ok(requests.every(path => path.endsWith('.jpg')));
    await player.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.cinema-player video')?.currentTime > 0);
    await page.keyboard.press('Escape');
    await player.waitFor({ state: 'detached' });
    assert.deepEqual(await page.evaluate(() => {
      const { music, screening } = window.__debug.audio();
      return [music, screening, sessionStorage.getItem('arc-music')];
    }), [false, false, '0']);
    assert.equal(await page.evaluate(() => window.__debug.place().current), 'cinema');
  }, { webgl2: false, reducedMotion: 'reduce', cinema });

  await run('放映厅：保留造币厂、体育场和地图的讲解入口', async page => {
    await serveMedia(page);
    const player = page.locator('.cinema-player');
    for (const [id, url, name] of [
      ['map', '?place=map&focus=mint&lang=zh', /▶.*夜校 · 第 3 集/],
      ['mint', '?place=mint&lang=zh', '看讲解'],
      ['stadium', '?place=stadium&lang=zh', '看讲解'],
    ]) {
      await open(page, url);
      await settled(page, id);
      await page.getByRole('button', { name }).click();
      await player.waitFor();
      assert.equal(await player.locator('video').getAttribute('src'), null);
      assert.equal(await page.evaluate(() => window.__debug.place().renderPaused), true);
      await page.keyboard.press('Escape');
      await player.waitFor({ state: 'detached' });
      assert.equal(await page.evaluate(() => window.__debug.place().renderPaused), false);
      assert.equal(await page.evaluate(() => window.__debug.place().current), id);
    }
  }, { reducedMotion: 'reduce', cinema });

  if (!shots) return;
  for (const lang of ['zh', 'en']) {
    const zh = lang === 'zh';
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
      const name = lang + '-' + viewport.width + 'x' + viewport.height;
      await run('放映厅截图 ' + name, async page => {
        await serveMedia(page);
        await open(page, '?place=cinema&ep=' + episode + '&lang=' + lang + '&capture=cinema');
        await settled(page, 'cinema');
        await page.locator('.cinema-card[data-selected=true] img').evaluate(img => img.decode());
        const play = page.getByRole('button', { name: zh ? '播放' : 'Play', exact: true });
        await play.waitFor();
        await shot(page, name + '-1-program');
        await page.getByRole('button', { name: zh ? '收起节目单' : 'Hide program', exact: true }).click();
        await shot(page, name + '-2-poster');
        await play.click();
        const controls = page.locator('.cinema-screen-controls');
        await page.locator('.cinema-screen-captions').getByText(zh ? '测试字幕' : 'Test caption').waitFor();
        await page.waitForFunction(() => document.querySelector('.cinema-screen-video')?.currentTime >= 1.3);
        await page.mouse.move(100, 420);
        const captionBox = await page.locator('.cinema-screen-captions').boundingBox();
        const controlsBox = await controls.boundingBox();
        assert.ok(captionBox.y + captionBox.height < controlsBox.y);
        await page.waitForFunction(() => window.__debug.cinema?.().hosts === 'hidden');
        await shot(page, name + '-3-screening');
        console.log('放映厅放映绘制 ' + name, await page.evaluate(() => {
          const { calls, triangles } = window.__debug.place().render;
          return { calls, triangles };
        }));
        await controls.getByRole('button', { name: zh ? '全屏' : 'Fullscreen', exact: true }).click();
        await page.waitForFunction(() => document.fullscreenElement === document.querySelector('.cinema-screen-video'));
        await shot(page, name + '-4-fullscreen');
        await page.evaluate(() => document.exitFullscreen());
      }, { viewport, screen: viewport, cinema });
    }
  }

}

async function serveMedia(page) {
  const requests = [];
  const clip = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=darkgreen:s=320x180:r=24',
    '-t', '16', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1'], { timeout: 15_000 });
  await page.route('**/cinema-fixture/**', async route => {
    const path = new URL(route.request().url()).pathname;
    requests.push(path);
    if (path.endsWith('.mp4')) return route.fulfill({ contentType: 'video/mp4', body: clip });
    if (path.endsWith('.vtt')) return route.fulfill({ contentType: 'text/vtt', body: 'WEBVTT\n\n00:00:00.000 --> 00:00:15.900\n' +
      (path.endsWith('.zh.vtt') ? '测试字幕' : 'Test caption') + '\n' });
    return route.fulfill({ status: 404 });
  });
  return requests;
}
