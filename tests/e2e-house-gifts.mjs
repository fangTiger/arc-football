import assert from 'node:assert/strict';

export async function giftScenarios({ test, open, settled, visible, screenshot, place }) {
  // 测试宿主每次创建独立的浏览器上下文，按相同视口比较落点。
  let first;
  for (const locale of ['en','zh']) await test('节日季 小屋：清晨跨日寻物落点 '+locale, async page=>{
    await open(page,'?place=xmas-house&season-date=2026-12-'+(locale==='en'?'15':'27')+'T09:00:00&lang='+locale);
    await settled(page,'xmas-house');
    await page.locator('[data-house=bed]').first().click();
    await visible(page,'.house-ui[data-phase=morning]');
    await page.locator('[data-house=hunt]').first().click();
    await page.locator('[data-house=start]').click();
    await page.waitForTimeout(1300);
    const spot=await page.locator('[data-gift=pickle]').boundingBox();
    assert.ok(spot && spot.width>0);
    if (first) assert.ok(Math.hypot(spot.x-first.x,spot.y-first.y)<2,'不同日期、语言与存档的落点应相同');
    first=spot;
  });
  await test('节日季 小屋：清晨拆礼物、摇雪、上发条、挂年份球与寻物', async page => {
    page.on('pageerror',error => console.error(error.stack));
    const ready = async () => { await settled(page, 'xmas-house'); await visible(page, '.house-ui'); };
    const action = id => page.locator('[data-house="' + id + '"]').first();
    const gift = id => page.locator('[data-gift="' + id + '"]');
    const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('arc-xmas-2026')).house);
    const start = async () => { if (await action('start').count()) await action('start').click(); };
    const play = async id => { await action(id).click(); await start(); };
    const shot = name => screenshot(page, 'xmas-house-morning-' + name, 'allow');
    await open(page, '?place=xmas-house&house-profile=1&season-date=2026-12-25T07:00:00');
    await ready();
    page.setDefaultTimeout(8000);
    await page.evaluate(() => {
      const key = 'arc-xmas-2026', data = JSON.parse(localStorage.getItem(key));
      data.house.stockings = [{ hook: 0, fabric: 'fair', name: 'Mia' }, { hook: 2, fabric: 'felt', name: '汤圆' }];
      localStorage.setItem(key, JSON.stringify(data));
    });
    await page.reload();
    await ready();
    await action('bed').click();
    await visible(page, '.house-ui[data-phase=morning]');
    for (let i = 0; i < 3; i++) {
      await play('gifts');
      await page.waitForTimeout(950);
      if (!i) {
        for (const [parcel, name] of [['box-0', /Mia/], ['box-1', /汤圆/]]) {
          await gift(parcel).hover();
          const tag = gift(parcel).locator('[data-gift=exhibit]');
          await tag.waitFor({ state: 'visible' });
          assert.match(await tag.innerText(), name);
        }
        await shot('gift-label');
        await page.mouse.move(0, 0);
        await page.waitForTimeout(140);
        await shot('presents');
      }
      await gift('box-' + i).click();
      const r = await gift('wrap').boundingBox();
      await page.mouse.move(r.x + r.width * .06, r.y + r.height * .42);
      await page.mouse.down();
      await page.mouse.move(r.x + r.width * .55, r.y + r.height * .48, { steps: 7 });
      if (!i) await shot('unwrap');
      await page.mouse.move(r.x + r.width, r.y + r.height * .5, { steps: 6 });
      await page.mouse.up();
      await gift('lid').click();
      assert.ok((await state()).morning.presents.includes(i));
      if (i === 2) {
        await page.waitForTimeout(950);
        console.log('年份球特写', (await place(page)).render);
        await shot('year');
        await gift('hang').click();
        assert.ok((await state()).morning.yearAt);
        break;
      }
      await gift('use').click();
      await start();
      await page.waitForTimeout(950);
      if (!i) {
        const ball = await gift('globe').boundingBox();
        await page.mouse.move(ball.x + ball.width * .3, ball.y + ball.height * .5);
        await page.mouse.down();
        for (const x of [.66,.3,.63]) await page.mouse.move(ball.x + ball.width * x, ball.y + ball.height * .5, { steps: 4 });
        await page.mouse.up();
        await page.waitForTimeout(380);
        assert.ok(await gift('globe').getAttribute('data-shaken'));
        const {calls,triangles,textures} = (await place(page)).render;
        console.log('雪景球摇晃特写', {calls,triangles,textures});
        if (calls > 360) console.warn('雪景球透射超过绘制参考线');
        await shot('globe');
      } else {
        assert.equal(await page.locator('[data-gift^="cylinder-"]').count(), 5);
        for (const j of [1, 2, 3, 4]) await gift('cylinder-' + j).click();
        await page.waitForTimeout(900);
        const box = await gift('musicBox').boundingBox();
        assert.ok(await gift('musicBox').evaluate((el,b) =>
          document.elementFromPoint(b.x+b.width*.82,b.y+b.height*.5) === el,box),
          '发条起笔位置落在可操作的摇柄热区');
        for (let j = 0; j <= 25; j++) {
          const angle = j * Math.PI / 10;
          await page.mouse.move(box.x + box.width * (.5 + .32 * Math.cos(angle)), box.y + box.height * (.5 + .32 * Math.sin(angle)));
          if (!j) await page.mouse.down();
        }
        await page.mouse.up();
        assert.ok(Number(await gift('musicBox').getAttribute('data-speed')) > 0);
        console.log('八音盒特写', (await place(page)).render);
        await shot('music-box');
      }
    }
    await page.reload();
    await ready();
    const { keepsakes, morning } = await state();
    assert.ok(keepsakes.globe && keepsakes.musicBox && keepsakes.cylinder === 4 && morning.yearAt);
    await page.keyboard.press('2');
    await page.waitForTimeout(950);
    await shot('mantel');
    await gift('shelf-globe').click();
    await gift('globe').waitFor();
    await page.keyboard.press('2');
    await gift('shelf-musicBox').click();
    await gift('musicBox').waitFor();
    await play('hunt');
    await page.waitForTimeout(1000);
    await gift('pickle').hover();
    await shot('pickle');
    await gift('pickle').click();
    assert.ok((await state()).morning.pickleAt);
    assert.match(await page.locator('.house-goal').innerText(), /luck/i);
    await page.evaluate(() => window.__debug.season('2026-12-26T07:00:00'));
    assert.ok(await page.locator('.house-ui').getAttribute('data-paper') !== null);
  });
}
