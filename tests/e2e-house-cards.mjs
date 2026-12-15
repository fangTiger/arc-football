import { greetings } from '../src/season/xmas/house/cards-data.js';
import assert from 'node:assert/strict';

export async function cardScenarios({ test, open, settled, visible, screenshot }) {
  const query = '&season-date=2026-12-25T07:00:00&lang=en';
  const received = (page, id) => page.waitForFunction(id =>
    JSON.parse(localStorage.getItem('arc-xmas-2026'))?.house?.places?.[id] === '12-25', id);
  await test('节日季 小屋：清晨三处实访、贺卡正背面与门前雪迹', async page => {
    // 直接到造币厂时，后台常驻的体育场不能算一次进场。
    await open(page, '?place=mint' + query);
    await settled(page, 'mint');
    await received(page, 'mint');
    assert.deepEqual(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('arc-xmas-2026')).house.places)), ['mint']);
    await open(page, '?place=stadium' + query);
    await settled(page, 'stadium');
    await received(page, 'stadium');
    await open(page, '?place=map&focus=clock' + query);
    await settled(page, 'map');
    const calendar = page.locator('.xmas-advent-open');
    await calendar.waitFor();
    assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('arc-xmas-2026')).house.places).length), 2);
    await calendar.click();
    await received(page, 'clock');
    await page.locator('.xmas-advent .xmas-close').click();
    await open(page, '?place=xmas-house&house-profile=1' + query);
    await settled(page, 'xmas-house');
    await page.locator('[data-house=bed]').first().click();
    await visible(page, '.house-ui[data-phase=morning]');
    await page.locator('[data-house=exit]').click();
    await settled(page, 'map');
    await page.locator('.xmas-house-label[data-tracks=on]').waitFor({state:'attached'});
    await page.evaluate(() => window.__debug.xmasView([635,18,-315], [622,4,-340]));
    await visible(page, '.xmas-house-label');
    await page.waitForTimeout(450);
    await screenshot(page, 'xmas-house-morning-city-tracks');
    await page.locator('#city-house-entry').click();
    await settled(page, 'xmas-house');
    await page.keyboard.press('3');
    await page.locator('[data-house=cards]').click();
    await page.locator('[data-house=start]').click();
    const cards = page.locator('.house-cards [data-sender]');
    assert.deepEqual((await cards.evaluateAll(items => items.map(el => el.dataset.sender))).sort(), ['clock','mint','stadium']);
    await visible(page,'.house-card-large canvas[data-print-ready]');
    await page.waitForTimeout(950);
    await screenshot(page, 'xmas-house-morning-cards');
    await page.locator('[data-sender=mint]').click();
    const back = page.locator('.house-card-back');
    assert.match(await back.innerText(), /pattern of stars/);
    await page.locator('[data-house=lang]').click();
    assert.match(await back.innerText(), /新雪上压了一圈星星/);
    await screenshot(page, 'xmas-house-morning-card-back');
    await page.locator('[data-sender=clock]').click();
    assert.match(await back.innerText(), /指针/);
    await page.locator('[data-sender=stadium]').click();
    assert.match(await back.innerText(), /看台/);
    await page.locator('.house-card-large').click();
    await visible(page, '.house-card-large canvas[data-print-ready]');
    assert.equal(await page.locator('.house-card-star').count(),0);
    // 三处实访验证入口，另置入其余场所的本机记录，检查满绳时才出现的纸星。
    await page.evaluate(ids=>{
      const key='arc-xmas-2026', data=JSON.parse(localStorage.getItem(key));
      for (const id of ids) data.house.places[id] ??= '12-25';
      localStorage.setItem(key,JSON.stringify(data));
    },Object.keys(greetings));
    await page.reload();
    await settled(page, 'xmas-house');
    await page.keyboard.press('3');
    await page.locator('[data-house=cards]').click();
    await visible(page,'.house-card-star');
    assert.equal(await cards.count(),24);
    await page.waitForFunction(() => document.querySelectorAll('.house-card-cord canvas[data-print-ready]').length === 24);
    await screenshot(page,'xmas-house-morning-card-star');
    const proof = await page.evaluate(() => window.__debug.houseVisual?.());
    if (proof) {
      assert.equal(proof.hashes.card[0],proof.hashes.card[1]);
      assert.ok(Object.values(proof.prints).some(print => print.thread === 'worker'));
    }
    for (const id of ['stadium','fx','mint','vault','gold','exchange','lending','workshop','dock']) {
      const card = page.locator('[data-sender='+id+']');
      if (await card.getAttribute('aria-pressed') !== 'true' || !(await back.count())) await card.click();
      if (!(await back.count())) await page.locator('.house-card-large').click();
      assert.match(await back.innerText(),new RegExp(greetings[id][1].slice(0,5)));
      await screenshot(page,'xmas-house-card-'+id+'-back');
      await page.locator('.house-card-large').click();
      await visible(page,'.house-card-large canvas[data-print-ready]');
      await screenshot(page,'xmas-house-card-'+id+'-front');
    }
  }, { reducedMotion:'reduce' });
}
