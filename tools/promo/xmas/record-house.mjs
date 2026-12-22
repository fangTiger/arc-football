// 录制圣诞小屋：预置一棵已挂好饰品、尚未开灯的树，再逐段拍开灯、炉边、故事书和拉炮。
// 用法：node tools/promo/xmas/record-house.mjs [拍次号]
import { launch, base, installPoseHook, takesDir } from './lib.mjs';
import { createTake } from './engine.mjs';

const takeId = process.argv[2] ?? '1';
// 隐藏小屋的清单、按钮和提示，只留画面与正在操作的纸面道具。
const houseCss = `.house-list, .house-system, .house-dial, .house-goal, .house-goal-outgoing, .house-kit, .promo-click-ring, .house-radio-control,
  .cracker-hit, .cracker-calendar, .cracker-visit, .house-fire-nav, .house-book nav, .house-book [data-house] { visibility: hidden !important; }`;

const { browser, context, page } = await launch();
await context.addInitScript(() => {
  if (localStorage.getItem('arc-xmas-2026')) return;
  const at = Date.now() - 3600_000;
  const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24];
  const slots = [2, 5, 8, 11, 13, 15, 17, 19, 20, 22, 24, 25, 27, 28, 30, 31, 33, 34, 35, 36, 38, 39, 40];
  let boxOpened = 0;
  for (const id of ids) boxOpened |= 1 << (id - 1);
  localStorage.setItem('arc-xmas-2026', JSON.stringify({ v: 1, house: {
    v: 1, lights: { style: 'warm', path: Array.from({ length: 120 }, (_, i) => Math.round(i % 60 * 255 / 59)) },
    boxOpened, ornaments: ids.map((id, i) => ({ id, slot: slots[i], at })), topper: { style: 'glass', tilt: 0 },
    litAt: at, plugged: true, bulbFixed: true, on: false, visits: [] } }));
});
const act = name => page.evaluate(name => {
  const el = [...document.querySelectorAll('[data-house="' + name + '"]')].find(node => node.offsetParent);
  if (!el) throw new Error('找不到按钮 ' + name);
  el.click();
}, name);

try {
  await page.goto(base + '/?capture=1&lang=en&place=xmas-house&net=mainnet', { waitUntil: 'load' });
  await page.waitForFunction(() => { const p = window.__debug?.place?.(); return p?.current === 'xmas-house' && !p.transition && !document.querySelector('[data-house-loading]'); }, null, { timeout: 90_000 });
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  await page.addStyleTag({ content: houseCss });
  await page.waitForTimeout(2500);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 200));
  await installPoseHook(page);
  // 小屋里只做缓慢推近：在应用摆好的相机上沿视线前移。
  const push = distance => page.evaluate(distance => { window.__xvPose = distance ? { push: distance } : null; }, distance);
  const advance = async ms => {
    for (let left = ms; left > 0; left -= 50) {
      await page.clock.runFor(50);
      await page.evaluate(() => window.__xv?.step(50));
    }
  };
  const record = async (name, steps) => {
    const take = await createTake(page, takesDir + 'house-' + name + '-' + takeId + '.mp4', { speed: 1 });
    const started = Date.now();
    await steps(take);
    await take.close();
    console.log(name, take.frames, '帧', ((Date.now() - started) / take.frames).toFixed(0), 'ms/帧');
  };

  // 树前：关着灯的客厅，一按开关，树灯和屋里的灯一起亮起来。
  await page.keyboard.press('1');
  await advance(1600);
  await record('tree', async take => {
    await take.hold(1.3);
    await act('switch');
    await take.hold(5.2, t => push(Math.max(0, t - 1.3) * .35));
  });
  // 壁炉：进入炉边模式。
  await push(0);
  await page.keyboard.press('2');
  await record('fire', async take => {
    await take.hold(1.4);
    await act('fire');
    await take.hold(5.6, t => push(Math.max(0, t - 2.6) * .3));
  });
  // 沙发：打开故事书并翻页。
  await push(0);
  await act('room');
  await advance(1500);
  await page.keyboard.press('5');
  await advance(1400);
  await record('story', async take => {
    await take.hold(.5);
    await act('story');
    await take.hold(.3);
    if (await page.locator('[data-house="start"]').count()) await act('start');
    await take.hold(3.2);
    await page.keyboard.press('ArrowRight');
    await take.hold(3);
  });
  // 茶几：拉圣诞拉炮。
  await page.keyboard.press('Escape');
  await record('cracker', async take => {
    await take.hold(.8);
    await act('crackers');
    await take.hold(.3);
    if (await page.locator('[data-house="start"]').count()) await act('start');
    await take.hold(1.4);
    const box = await page.locator('.cracker-pull').boundingBox();
    const y = box.y + box.height / 2, x0 = box.x + box.width * .3;
    const distance = Math.min(box.width * .215, x0 * .84) + 12;
    await page.mouse.move(x0, y);
    await page.mouse.down();
    const frames = 50;
    for (let i = 1; i <= frames; i++) {
      await page.mouse.move(x0 - distance * (i / frames) ** 1.4, y);
      await take.frame();
    }
    await page.mouse.up();
    await take.hold(3.5);
  });
} finally {
  await browser.close();
}
