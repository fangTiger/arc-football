import assert from 'node:assert/strict';

export async function crackerScenarios({ test, open, settled, visible, screenshot }) {
  await test('节日季 小屋：编号拉炮、重看、纸冠和玩具架', async page => {
    await open(page, '?place=xmas-house&house-profile=1&season-date=2026-12-15T12:00:00');
    await settled(page, 'xmas-house');
    const click = name => page.locator('[data-house="' + name + '"]').first().click();
    const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('arc-xmas-2026')).house);
    const pull = async factor => {
      const box = await page.locator('[data-cracker=pull]').boundingBox();
      const x = box.x + box.width * .2, y = box.y + box.height * .5;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - box.width * factor, y, { steps: 8 });
      await page.mouse.up();
    };
    await visible(page, '.house-ui');
    await page.keyboard.press('5');
    await page.waitForTimeout(950);
    await page.locator('[data-cracker=table]').click();
    await click('start');
    await page.waitForTimeout(890);
    assert.equal(await page.locator('[data-cracker-day]').count(), 12);
    await visible(page,'[data-cracker=pull] canvas.cracker-paper[data-print-ready]');
    assert.equal(await page.locator('[data-cracker=pull] canvas').count(),2);
    assert.ok(await page.locator('[data-cracker=pull] canvas.cracker-paper').evaluate(canvas =>
      canvas.getContext('2d').getImageData(540,181,1,1).data[3] > 0));
    await screenshot(page, 'xmas-house-morning-cracker-entry');
    await pull(.04);
    assert.equal(Object.keys((await save()).crackers).length, 0);
    await pull(.3);
    await visible(page, '[data-cracker-result="12-25"]');
    await page.locator('[data-cracker-day="12-26"]').click();
    await pull(.3);
    await visible(page, '[data-cracker-result="12-26"]');
    await screenshot(page,'xmas-house-morning-cracker-offer','allow');
    const note = page.locator('.cracker-joke');
    assert.match(await note.innerText(), /tape measure/i);
    assert.match(await page.locator('.house-goal').innerText(), /you have it/i);
    await click('lang');
    assert.match(await note.innerText(), /卷尺/);
    await page.locator('[data-cracker=frame]').click();
    assert.equal((await save()).crown.place, 'frame');
    await page.locator('[data-cracker-day="12-25"]').click();
    await visible(page, '[data-cracker-result="12-25"]');
    assert.match(await page.locator('.house-goal').innerText(), /你拿到/);
    await screenshot(page, 'xmas-house-morning-cracker-gifts');
    await page.locator('[data-cracker=cat]').click();
    assert.equal((await save()).crown.place, 'cat');
    assert.equal((await save()).crown.day, '12-25');
    await page.locator('[data-cracker-day="12-26"]').click();
    assert.equal(await page.locator('[data-cracker=pull]').count(), 0);
    assert.equal(Object.keys((await save()).crackers).length, 2);
    await page.locator('.cracker-visit').click();
    await visible(page, '.house-ui[data-station="6"]');
    await page.waitForTimeout(4300);
    await screenshot(page, 'xmas-house-morning-cracker-shelf');
  });
}
