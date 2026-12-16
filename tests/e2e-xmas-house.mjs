import { nightScenarios } from './e2e-house-night.mjs';
import { cardScenarios } from './e2e-house-cards.mjs';
import { crackerScenarios } from './e2e-house-crackers.mjs';
import { giftScenarios } from './e2e-house-gifts.mjs';
import assert from 'node:assert/strict';

export async function houseScenarios({ test, open, settled, visible, screenshot: capture, escape, place }) {
  const screenshot = async (page, name, animations) => {
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    const proof = await page.evaluate(() => window.__debug.houseVisual?.());
    const hashes = proof?.hashes;
    if (hashes) for (const [kind,[actual,repeat]] of Object.entries(hashes)) {
      assert.equal(actual,repeat,kind+' 的重复印刷像素应一致');
    }
    const samples = Object.entries(proof?.prints ?? {});
    if (samples.length && /story-13|card-star|cracker-gifts|eve-(bauble|golden|reply|unpack)|morning-presents|morning-recap/.test(name)) {
      const slowest = Math.max(...samples.map(([,sample]) => sample.ms));
      console.log('物件验收',name,JSON.stringify({slowest,hashes}));
    }
    return capture(page, name.replace(/^xmas-house-/, 'xmas-house-v4-'), animations);
  };
  const id = 'xmas-house', date = '&season-date=2026-12-10T12:00:00';
  const action = (page, name) => page.locator('[data-house="' + name + '"]');
  const save = page => page.evaluate(() => JSON.parse(localStorage.getItem('arc-xmas-2026')).house);
  const ready = async page => { await settled(page, id); await visible(page, '.house-ui'); };
  await test('节日季 小屋：字体按需加载与双语正体', async page => {
    await open(page, '?place=map&lang=en' + date);
    await settled(page, 'map');
    const fontBytes = () => page.evaluate(() => Object.fromEntries(performance.getEntriesByType('resource')
      .filter(entry => /\.woff2$/.test(entry.name))
      .map(entry => [new URL(entry.name).pathname, entry.encodedBodySize])));
    assert.deepEqual(await fontBytes(), {}, '城市首屏没有请求小屋字体');
    await screenshot(page, 'xmas-house-city');
    await page.locator('#city-house-entry').click();
    await ready(page);
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    assert.equal(await page.locator('.house-ui').getAttribute('lang'), 'en');
    assert.ok(await page.evaluate(() => [...document.fonts].some(face =>
      face.family === 'Alegreya' && face.status === 'loaded') && document.fonts.check('16px Alegreya')));
    await action(page, 'lang').click();
    await page.evaluate(() => document.fonts.load('16px "LXGW WenKai Screen"', '今晚'));
    assert.equal(await page.locator('.house-ui').getAttribute('lang'), 'zh-CN');
    assert.ok(await page.evaluate(() => [...document.fonts].some(face =>
      face.family.replaceAll('"', '') === 'LXGW WenKai Screen' && face.status === 'loaded') &&
      document.fonts.check('16px "LXGW WenKai Screen"', '今晚')));
    assert.deepEqual(await page.locator('.house-ui :lang(zh)').evaluateAll(nodes => nodes
      .filter(el => el instanceof HTMLElement && el.textContent.trim() && getComputedStyle(el).fontStyle !== 'normal')
      .map(el => el.textContent.trim())), []);
    assert.ok(await page.locator('.house-ui').evaluate(el => el.matches(':has(.house-dial-pointer)')));
    await screenshot(page, 'xmas-house-room-zh');
    const bytes = await fontBytes();
    console.log('小屋首访字体', bytes);
    assert.ok(Object.values(bytes).reduce((sum, size) => sum + size, 0) <= 600_000);
    assert.ok(Object.keys(bytes).some(file => /lxgwwenkai-house-room/.test(file)));
    assert.ok(Object.keys(bytes).every(file => !/lxgwwenkaiscreen-subset/.test(file)), '内置首屏文字由小屋常用字切片覆盖');
  });
  const focusHouse = async page => {
    await page.evaluate(() => window.__debug.xmasView([632, 14, -314], [622, 5, -342]));
    await visible(page, '.xmas-house-label');
  };
  await test('节日季 小屋：五个站点取景与渲染预算', async page => {
    const gpuErrors = [];
    page.on('console', message => {
      if (/Shader Error|GL_INVALID|Framebuffer is incomplete/.test(message.text())) gpuErrors.push(message.text());
    });
    await open(page, '?place=xmas-house&house-profile=1' + date);
    await ready(page);
    for (const [index, name] of ['room', 'tree', 'hearth', 'desk', 'craft', 'sofa'].entries()) {
      if (index) await page.keyboard.press(String(index));
      await visible(page, '.house-ui[data-station="' + index + '"]');
      await page.waitForTimeout(index ? 900 : 1400);
      await screenshot(page, 'xmas-house-' + name);
      const { calls, triangles, textures, quality } = (await place(page)).render;
      console.log('小屋站点 ' + name, { calls, triangles, textures, quality });
      if (calls > 180 || triangles > 350000) console.warn('室内超过渲染参考线');
    }
    const performance = await page.evaluate(() => window.__debug.houseVisual());
    console.log('小屋贴图与景深', performance);
    assert.ok(performance.sceneDepth, '小屋镜头读取场景深度');
    if (performance.gpuMedianMs > 1 || performance.textureMs > 250 || performance.textureSliceMs > 6 ||
        performance.textureBytes + performance.targetBytes > 48 * 1024 ** 2) console.warn('小屋超过景深或贴图参考线');
    await page.getByRole('button', { name: 'Open the cloth book' }).click();
    await action(page, 'start').click();
    await visible(page, '.house-book');
    assert.deepEqual(gpuErrors, []);
    await visible(page,'.house-book canvas[data-print-ready]');
    const proof = await page.evaluate(() => window.__debug.houseVisual());
    assert.ok(proof.hashes.story?.length === 2);
    assert.equal(proof.prints['story/mantel/0/2']?.thread,'worker');
    console.log('故事书套印',proof.hashes,proof.prints);
  }, { reducedMotion: 'reduce', deviceScaleFactor: 1.75 });
  await test('节日季 小屋：三入口、镜头和后退', async page => {
    await open(page, '?place=map' + date);
    await settled(page, 'map');
    await page.keyboard.press('Shift');
    await page.waitForFunction(() => {
      const carol = window.__debug.carol?.();
      return carol?.playing && carol.source === 'recording' && carol.room === 'map';
    });
    await page.locator('.xmas-tree-label').hover();
    const original = (await place(page)).camera;
    await page.locator('#xmas-tree-enter').click();
    await ready(page);
    await screenshot(page, 'xmas-house-room-entry');
    await page.waitForFunction(() => {
      const carol = window.__debug.carol?.();
      return carol?.playing && carol.source === 'recording' && carol.room === 'house';
    });
    const radio = action(page, 'radio-next');
    await radio.hover();
    await visible(page, '.house-radio-track');
    const tooltip = page.locator('.house-radio-track');
    assert.ok((await tooltip.locator('[lang=en]').innerText()).includes(await page.evaluate(() => window.__debug.carol().track)));
    assert.match(await tooltip.locator(':lang(zh-CN)').innerText(), /\p{Script=Han}.* · .*\p{Script=Han}/u);
    await screenshot(page, 'xmas-house-radio');
    const track = await page.evaluate(() => window.__debug.carol().track);
    await radio.click();
    await page.waitForFunction(previous => {
      const carol = window.__debug.carol();
      return carol.track !== previous && carol.source === 'recording' && carol.playing;
    }, track);
    await action(page, 'radio-toggle').click();
    await page.waitForFunction(() => !window.__debug.carol().playing);
    await page.goBack();
    await settled(page, 'map');
    await page.waitForFunction(() => window.__debug.carol()?.room === 'map' && window.__debug.carol().playing);
    const restored = (await place(page)).camera;
    assert.ok(original.every((n, i) => Math.abs(restored[i] - n) < 1));
    await focusHouse(page);
    const { width, height } = page.viewportSize();
    await page.mouse.move(width / 2, height / 2);
    await visible(page, '#xmas-house-card');
    await screenshot(page, 'xmas-house-exterior');
    await page.mouse.click(width / 2, height / 2);
    const panel = page.locator('.city-panel');
    await panel.getByRole('heading', { name: 'The Christmas Tree' }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('focus'), id);
    await panel.getByRole('button', { name: 'Step inside' }).click();
    await ready(page);
    await action(page, 'exit').click();
    await settled(page, 'map');
    await page.locator('#city-house-entry').click();
    await ready(page);
    for (const i of [1, 2, 3, 4, 5]) {
      await page.keyboard.press(String(i));
      await visible(page, '.house-ui[data-station="' + i + '"]');
    }
    await escape(page);
    await escape(page);
    await settled(page, 'map');
  });

  await test('节日季 小屋：引导、补开、换语言、装树修灯和跨标签恢复', async page => {
    await open(page, '?place=xmas-house' + date);
    await ready(page);
    const start = Date.now();
    const click = name => action(page, name).click();
    await click('lights');
    await click('lang');
    assert.match(await page.locator('.house-list').innerText(), /节日清单/);
    assert.match(await page.locator('.house-help').innerText(), /按住/);
    await screenshot(page, 'xmas-house-instructions');
    await click('start');
    await click('vintage');
    await page.waitForTimeout(820);
    await screenshot(page, 'xmas-house-spiral');
    const { width, height } = page.viewportSize();
    await page.mouse.move(width * .5, height * .76);
    await page.mouse.down();
    await page.mouse.move(width * .51, height * .56, { steps: 8 });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('arc-xmas-2026')).house.lights.path.length >= 20);
    await page.mouse.up();
    const paused = (await save(page)).lights.path.length;
    await page.waitForTimeout(240);
    assert.equal((await save(page)).lights.path.length, paused);
    await page.mouse.down();
    await page.mouse.move(width * .51, height * .25, { steps: 12 });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('arc-xmas-2026')).house.lights.path.length === 120);
    await page.mouse.up();
    await click('box');
    await click('start');
    assert.equal(await page.locator('.house-doors button:enabled').count(), 24);
    await click('door-1');
    await click('peel');
    await click('peel');
    assert.match(await page.locator('.house-story').innerText(), /玻璃小鸟/);
    await click('lang');
    assert.match(await page.locator('.house-story').innerText(), /glass bird/i);
    await screenshot(page, 'xmas-house-heirloom');
    await action(page, 'ornament').dragTo(page.locator('.house-ui'), { targetPosition: { x: width * .5, y: height * .54 } });
    assert.equal((await save(page)).ornaments.length, 1);
    const elapsed = Date.now() - start;
    console.log('首次挂灯和饰品耗时（毫秒）', elapsed);
    assert.ok(elapsed < 60_000);
    const before = await save(page);
    await page.reload();
    await ready(page);
    assert.deepEqual(await save(page), before);
    await click('box');
    await page.evaluate(() => window.__debug.season('2026-12-25T07:00:00'));
    await page.waitForFunction(() => document.querySelectorAll('.house-doors button:enabled').length === 24);
    await page.evaluate(() => window.__debug.season('2026-12-10T12:00:00'));
    await click('top');
    await click('start');
    await click('tin');
    await page.keyboard.down('Space');
    await page.waitForFunction(() => document.querySelector('.house-ui').dataset.lift === 'up');
    await page.keyboard.up('Space');
    await click('power');
    await click('start');
    const count = await action(page, 'count').boundingBox();
    assert.ok(count && Math.abs(count.x + count.width / 2 - width / 2) < 10, '倒数控件位于画面中央');
    for (let i = 3; i > 0; i--) await click('count');
    await action(page, 'plug').dragTo(action(page, 'socket'));
    await action(page, 'loose').waitFor();
    await page.waitForTimeout(820);
    await screenshot(page, 'xmas-house-loose');
    assert.equal(await page.locator('.house-repair button').count(), 8);
    await click('bulb-1');
    assert.ok(!(await save(page)).bulbFixed);
    await click('loose');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('arc-xmas-2026')).house.bulbFixed, null, { timeout: 4000 });
    const lit = await save(page);
    assert.ok(lit.litAt && lit.on && lit.topper.style === 'tin');
    const next = await page.context().newPage();
    const url = page.url();
    await page.close();
    await next.goto(url);
    await ready(next);
    assert.deepEqual(await save(next), lit);
    assert.equal(await action(next, 'loose').count(), 0);
    await next.keyboard.press('1');
    await next.waitForTimeout(1050);
    await screenshot(next, 'xmas-house-lit');
    await action(next, 'switch').click();
    assert.ok(!(await save(next)).on);
    await action(next, 'switch').click();
    assert.ok((await save(next)).on);
    assert.equal(await action(next, 'loose').count(), 0);
    const { calls, triangles } = (await place(next)).render;
    console.log('小屋绘制调用与三角面', calls, triangles);
    if (calls > 180 || triangles > 350000) console.warn('室内超过渲染参考线');
    await action(next, 'exit').click();
    await settled(next, 'map');
    await focusHouse(next);
    await screenshot(next, 'xmas-house-window');
    return next;
  }, { reducedMotion: 'reduce' });

  await test('节日季 小屋：节日关闭的深链提示', async (page, chunks) => {
    await open(page, '?place=xmas-house&xmas=0' + date);
    await settled(page, 'map');
    await page.getByText(/Christmas House opens each December/).waitFor({ timeout: 5000 });
    assert.equal(await page.locator('#city-house-entry,.xmas-house-label,[data-house^=radio-]').count(), 0);
    assert.equal(await page.evaluate(() => window.__debug.carol?.()), undefined);
    assert.ok(!(await place(page)).route.params.place?.includes('house'));
  });

  await test('节日季 H：小屋炉边模式、旧频道与退场', async page => {
    await open(page, '?yule' + date);
    await ready(page);
    await action(page, 'lang').click();
    await page.waitForFunction(() => {
      const carol = window.__debug.carol?.();
      return carol?.room === 'house' && carol.source === 'recording' && carol.playing;
    });
    assert.match(await action(page, 'log').innerText(), /添一根柴/);
    await action(page, 'lang').click();
    await action(page, 'poke').click();
    await action(page, 'log').click();
    await action(page, 'full').click();
    await page.waitForFunction(() => !!document.fullscreenElement);
    await page.waitForTimeout(1000);
    await screenshot(page, 'xmas-house-fireside');
    await action(page, 'full').click();
    await page.evaluate(() => window.__debug.season('2027-01-07T00:00:01'));
    await settled(page, 'map');
    assert.equal(await page.locator('#city-house-entry,.house-ui').count(), 0);
  }, { reducedMotion: 'no-preference' });

  const scene = async (page, time = '24T19:00:00') => {
    await open(page, '?place=xmas-house&house-profile=1&season-date=2026-12-' + time);
    await ready(page);
    page.setDefaultTimeout(7000);
  };
  const play = async (page, id) => {
    await action(page, id).first().click();
    if (await action(page, 'start').count()) await action(page, 'start').click();
  };
  const shot = (page, name) => screenshot(page, 'xmas-house-eve-' + name);
  await test('节日季 小屋：平安夜午夜响铃与清晨替代', async page => {
    // 旁听浏览器实际排程的非静音采样，仍由原生节点播放。
    await page.addInitScript(() => {
      const path = Array.from({ length: 120 }, (_, i) => Math.round(i % 60 * 255 / 59));
      localStorage.setItem('arc-xmas-2026', JSON.stringify({ v: 1, house: {
        v: 1, lights: { style: 'vintage', path }, topper: { style: 'tin', tilt: 0 },
        plugged: true, bulbFixed: true, on: true, litAt: +new Date(2026, 11, 24, 19),
      } }));
      window.roofSamples = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.context.state === 'running' && this.buffer?.sampleRate === 22050 &&
            this.buffer.getChannelData(0).some(n => Math.abs(n) > .001)) {
          window.roofSamples.push({ duration: this.buffer.duration, at: args[0] });
        }
        return start.apply(this, args);
      };
    });
    await scene(page, '24T23:59:50');
    assert.match(await page.locator('.house-list').innerText(), /Go to bed/);
    await action(page, 'lang').click();
    await page.locator('.house-ash').waitFor({ timeout: 15000 });
    const samples = await page.evaluate(() => window.roofSamples);
    const bells = samples.filter(s => Math.abs(s.duration - .168) < .001);
    const steps = samples.filter(s => Math.abs(s.duration - 1.4) < .001);
    assert.ok(bells.length >= 7 && steps.length >= 2 && steps.at(-1).at > bells.at(-1).at, '午夜铃声和脚步已排程');
    assert.ok(await action(page, 'bed').isVisible());
    await page.waitForTimeout(1250);
    const falling = await page.locator('.house-ash i').evaluateAll(bits =>
      bits.some(bit => Number(getComputedStyle(bit).opacity) > .1 && bit.getBoundingClientRect().y > innerHeight * .36));
    assert.ok(falling, '煤灰已离开起点，正向炉膛飘落');
    await screenshot(page, 'xmas-house-eve-midnight', 'allow');
    await play(page, 'bed');
    await visible(page, '.house-ui[data-phase=morning]');
    await visible(page, '[data-mantel=note]');
    await page.waitForTimeout(1650);
    await shot(page, 'welcome');
    await play(page, 'reply');
    assert.match(await page.locator('.house-reply').innerText(), /每一位/);
    await play(page, 'unpack');
    await page.locator('[data-open-hook="0"]').click();
    await visible(page, '[data-mantel=contents]');
    assert.deepEqual((await save(page)).morning.stockings, [0]);
  });

  const stroke = async (page, locator, points) => {
    const rect = await locator.boundingBox();
    for (const [i, [x, y]] of points.entries()) {
      await page.mouse.move(rect.x + x * rect.width, rect.y + y * rect.height, { steps: i ? 4 : 1 });
      if (!i) await page.mouse.down();
    }
    await page.mouse.up();
  };
  await test('节日季 小屋：平安夜手作、路径重放与树枝', async page => {
    page.on('pageerror',error => console.error(error.stack));
    await scene(page, '10T12:00:00');
    await play(page, 'craft');
    const craft = id => page.locator('[data-craft="' + id + '"]');
    const canvas = page.locator('canvas.craft-paper');
    const make = async () => {
      for (let i = 0; i < 3; i++) await craft('fold').click();
      await canvas.evaluate(c => Promise.all(c.getAnimations().map(a => a.finished)));
      for (let i = 0; i < 3; i++) {
        assert.ok(await craft('unfold').isDisabled());
        const h = i * .1;
        await stroke(page, canvas, [[.34,.24+h],[.46,.32+h],[.37,.38+h]]);
      }
      await craft('unfold').click();
    };
    assert.match(await page.locator('.craft-board').innerText(), /Practice/);
    await make();
    await shot(page, 'craft');
    await craft('window').click();
    const practice = (await save(page)).practiceFlake;
    assert.ok(practice.cuts.length && practice.place === 'window');
    assert.equal((await save(page)).snowflakes.length, 0);
    await craft('again').click();
    await make();
    await craft('branch').click();
    const snow = (await save(page)).snowflakes;
    await page.reload();
    await ready(page);
    assert.deepEqual((await save(page)).practiceFlake, practice);
    assert.deepEqual((await save(page)).snowflakes, snow);
    await action(page, 'station-4').click();
    await play(page, 'bauble');
    await craft('text').fill('冬天 2026');
    await craft('color-2').click();
    const glass = page.locator('.craft-glass-touch');
    await page.waitForTimeout(950);
    await glass.click({position:{x:(await glass.boundingBox()).width*.5,y:(await glass.boundingBox()).height*.50}});
    await shot(page, 'bauble');
    await craft('hang').click();
    const { bauble } = await save(page);
    assert.ok(bauble.text === '冬天 2026' && bauble.color === 2 && bauble.dots.length === 1);
    await action(page, 'exit').click();
    await settled(page, 'map');
    await page.evaluate(() => window.__debug.xmasView([636, 24, -340], [634, 21, -363]));
    await visible(page, '.xmas-branch-label');
    await page.locator('.xmas-branch-label').hover();
    await shot(page, 'branch');
    await page.evaluate(() => window.__debug.xmasView([642, 6, -336], [629, 3.7, -340]));
    await page.waitForTimeout(550);
    await shot(page, 'window');
  }, { reducedMotion: 'reduce' });

  await test('节日季 小屋：平安夜长袜、寄信、点心、封炉与早晨回访', async page => {
    await scene(page);
    const mantel = name => page.locator('[data-mantel="' + name + '"]');
    const letter = name => page.locator('[data-letter="' + name + '"]');
    await play(page, 'stockings');
    await mantel('name').focus();
    await page.keyboard.insertText('小雨');
    await page.keyboard.type('1');
    assert.equal(await mantel('name').inputValue(), '小雨1');
    assert.ok(await mantel('name').evaluate(el => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.x + 8, r.y + 8) === el;
    }));
    await mantel('sock').dragTo(page.locator('[data-hook="0"]'));
    assert.equal((await save(page)).stockings[0].name, '小雨1');
    for (let i = 1; i <= 5; i++) {
      await mantel(['fair','felt','patch','cable'][i % 4]).click();
      await mantel('name').fill(['','Mia','小满','Noah','Pip','Jo'][i]);
      await page.locator('[data-hook="' + i + '"]').click();
    }
    await page.waitForTimeout(900);
    await shot(page, 'stockings');
    assert.equal((await save(page)).stockings.length, 6);
    await action(page, 'station-3').click();
    await play(page, 'letter');
    assert.equal(await letter('sign').inputValue(), '小雨1');
    await letter('year').fill('built a little house');
    await letter('wish0').fill('a quiet snowfall');
    await letter('others').fill('平安回家');
    await page.waitForTimeout(1000);
    await shot(page, 'letter');
    await action(page, 'lang').click();
    await shot(page, 'letter-zh');
    await action(page, 'lang').click();
    await letter('fold').click();
    await letter('burn').click();
    assert.ok(!(await save(page)).letter.sentAt, '短按不能寄出信件');
    await letter('burn').hover();
    await page.mouse.down();
    await visible(page, '[data-letter=fly]');
    await page.mouse.up();
    assert.ok((await save(page)).letter.sentAt);
    await letter('fly').click();
    await visible(page, '.house-flight');
    await page.waitForTimeout(1650);
    await shot(page, 'flight');
    await page.locator('.house-flight').click();
    await action(page, 'station-3').click();
    await play(page, 'letter');
    assert.ok(await letter('wish0').evaluate(el => el.readOnly));
    const start = Date.now();
    await letter('fly').click();
    await page.locator('.house-flight').waitFor({ state: 'detached', timeout: 12000 });
    assert.ok(Date.now() - start >= 7800);
    await play(page, 'treats');
    for (let i = 0; i < 3; i++) await page.locator('[data-cookie="' + i + '"]').click();
    await mantel('serve').click();
    assert.deepEqual((await save(page)).treats.cookies, [0,1,2]);
    await mantel('uk').click();
    await mantel('serve').click();
    assert.equal((await save(page)).treats.set, 'uk');
    await page.waitForTimeout(820);
    await shot(page, 'treats');
    await play(page, 'bank');
    await mantel('poker').dragTo(mantel('embers'));
    assert.ok((await save(page)).bankedAt);
    await action(page, 'exit').click();
    await settled(page, 'map');
    await focusHouse(page);
    await shot(page, 'banked');
    await scene(page, '25T07:00:00');
    await play(page, 'bed');
    await visible(page, '.house-ui[data-phase=morning]');
    assert.equal(await page.locator('[data-open-hook]').count(), 6);
    assert.equal(await mantel('note').count(), 0);
    await page.locator('.house-night').waitFor({ state: 'detached' });
    await shot(page, 'morning');
    await screenshot(page, 'xmas-house-morning-late-dawn');
    await play(page, 'crackers');
    await page.waitForTimeout(900);
    await screenshot(page, 'xmas-house-morning-cracker');
    await action(page, 'station-0').click();
    await play(page, 'reply');
    await visible(page, '.house-list .done[data-house=reply]');
    const reply = page.locator('.house-reply');
    assert.match(await reply.innerText(), /a quiet snowfall/);
    assert.match(await reply.innerText(), /mince pie and hot tea/);
    await page.waitForTimeout(800);
    await shot(page, 'reply-en');
    await action(page, 'lang').click();
    assert.match(await reply.innerText(), /平安回家/);
    await page.waitForTimeout(1000);
    await shot(page, 'reply');
    await play(page, 'unpack');
    await page.locator('[data-open-hook="1"]').click();
    assert.equal(await mantel('contents').locator('button').count(), 5);
    await mantel('coins').click();
    await mantel('orange').click();
    assert.deepEqual((await save(page)).morning.stockings, [1]);
    await shot(page, 'unpack');
    await mantel('top').click();
    await visible(page, '[data-mantel=spin]');
    await action(page, 'station-2').click();
    await action(page, 'fire').click();
    await action(page, 'music').click();
    assert.equal(await action(page, 'music').getAttribute('aria-pressed'), 'true');
    await visible(page, '.house-ui.idle');
    await page.waitForTimeout(450);
    await shot(page, 'fireside');
    await page.mouse.move(25, 25);
    await page.locator('.house-ui.idle').waitFor({ state: 'detached' });
  }, { reducedMotion: 'reduce' });

  await test('节日季 小屋：平安夜练习锅、高亮、划十字与爆栗', async page => {
    await scene(page);
    await action(page, 'station-2').click();
    await action(page, 'chestnuts').click();
    assert.equal(await page.locator('.house-help svg').count(), 4);
    await action(page, 'start').click();
    await visible(page, '.house-roast.practice');
    const nut = page.locator('[data-nut="0"]');
    for (const a of [.24, .76]) await stroke(page, nut, [[a,.24],[1-a,.76]]);
    assert.equal(await nut.getAttribute('data-cut'), '3');
    await shot(page, 'chestnuts');
    const handle = page.locator('[data-roast=handle]');
    await stroke(page, handle, [[.58,.5],[.58,-.5]]);
    await visible(page, '.house-roast[data-phase=roast]');
    await page.waitForFunction(() => document.querySelectorAll('[data-grade=burst]').length === 5);
    await page.waitForFunction(() => document.querySelector('.house-roast.sizzling'));
    await page.keyboard.press('Space');
    await page.waitForFunction(() => !document.querySelector('.house-roast.sizzling'));
    await stroke(page, handle, [[.58,.5],[.58,1.5]]);
    await visible(page, '.house-roast[data-phase=result]');
    assert.deepEqual((await save(page)).chestnuts, { batches: 1, bestGolden: 0 });
    await page.locator('[data-roast=again]').click();
    assert.equal(await page.locator('.house-roast.practice').count(), 0);
    for (let i = 0; i < 6; i++) {
      const next = page.locator('[data-nut="' + i + '"]');
      for (const a of [.24, .76]) await stroke(page, next, [[a,.24],[1-a,.76]]);
      assert.equal(await next.getAttribute('data-cut'), '3');
    }
    await stroke(page, handle, [[.58,.5],[.58,-.5]]);
    for (let i = 0; i < 3; i++) {
      await page.locator('.house-roast.sizzling').waitFor({ timeout: 16000 });
      await page.keyboard.press('Space');
      await page.locator('.house-roast.sizzling').waitFor({ state: 'detached' });
    }
    await page.locator('.house-roast.ready').waitFor({ timeout: 16000 });
    await stroke(page, handle, [[.58,.5],[.58,1.5]]);
    assert.equal(await page.locator('[data-grade=golden]').count(), 6);
    assert.deepEqual((await save(page)).chestnuts, { batches: 2, bestGolden: 6 });
    await shot(page, 'golden');
  });

  await test('节日季 小屋：平安夜双语故事与就寝后清晨', async page => {
    page.on('pageerror',error => console.error(error.stack));
    await scene(page);
    await play(page, 'story');
    const book = page.locator('.house-book');
    assert.equal(await page.evaluate(() => window.__debug.carol().ducked), true);
    assert.match(await book.innerText(), /night before Christmas/);
    await page.waitForTimeout(800);
    await visible(page,'.house-book canvas[data-print-ready]');
    await shot(page, 'story-en');
    await action(page, 'lang').click();
    assert.match(await book.innerText(), /圣诞前夜/);
    await page.waitForTimeout(900);
    await visible(page,'.house-book canvas[data-print-ready]');
    await shot(page, 'story');
    for (let i = 1; i <= 13; i++) {
      if (i > 1) await page.locator('[data-book=next]').click();
      const image = book.locator('canvas[data-print-ready]');
      await image.evaluate(c => Promise.all(c.closest('.house-book').getAnimations({subtree:true}).map(a => a.finished.catch(() => {}))));
      await shot(page,'story-'+String(i).padStart(2,'0'));
    }
    assert.ok((await save(page)).storyRead);
    await page.locator('[data-book=bed]').click();
    await visible(page, '.house-night');
    assert.equal(await page.evaluate(() => window.__debug.carol().ducked), false);
    await visible(page, '.house-ui[data-phase=morning]');
    assert.ok((await save(page)).bedAt);
  });

  await test('节日季 小屋：平安夜竖屏两端挂钩与输入法', async page => {
    await scene(page);
    await play(page, 'stockings');
    const input = page.locator('[data-mantel=name]');
    await input.focus();
    await input.dispatchEvent('compositionstart');
    await input.dispatchEvent('keydown', { isComposing: true, key: '3' });
    await page.keyboard.insertText('平安');
    await input.dispatchEvent('compositionend', { data: '平安' });
    assert.ok(await input.evaluate(el => document.activeElement === el));
    await page.locator('[data-hook="5"]').click();
    await input.fill('June');
    await page.locator('[data-hook="0"]').click();
    assert.equal((await save(page)).stockings.map(sock => sock.name).join('/'), '平安/June');
    await shot(page, 'portrait');
    const kit = await page.locator('.mantel-kit').boundingBox();
    const goal = await page.locator('.house-goal').boundingBox();
    assert.ok(kit.y + kit.height <= goal.y, '竖屏面料卡不遮挡大字目标');
  }, { viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });

  const ctx = {test,open,settled,visible,screenshot,escape,place};
  await nightScenarios(ctx);
  await giftScenarios(ctx);
  await crackerScenarios(ctx);
  await cardScenarios(ctx);
}
