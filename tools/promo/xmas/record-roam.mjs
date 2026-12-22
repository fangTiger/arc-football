// 录制漫游：开车穿过通往公园的灯光隧道，在隧道尽头起飞、掠过大树并翻滚。
// 用法：node tools/promo/xmas/record-roam.mjs [拍次号]
import { launch, openCity, cleanCss, setBeam, installPoseHook, takesDir } from './lib.mjs';
import { createTake, FPS } from './engine.mjs';

const takeId = process.argv[2] ?? '1';
// 时间以成片秒计：[时刻, 动作]
const script = [
  [0, 'down:w'], [0, 'camera:low'], [.9, 'down:Shift'],
  [4.6, 'down:Space'], [5.2, 'camera:side'], [6.4, 'up:Shift'],
  [7.4, 'camera:orbit'], [7.6, 'press:r'], [9.2, 'up:Space'], [9.9, 'press:r'], [11.6, 'camera:default'],
];
const seconds = 13;

const { browser, page } = await launch();
try {
  await openCity(page);
  await page.addStyleTag({ content: cleanCss });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 200));
  await installPoseHook(page);
  await page.evaluate(() => { window.__xvPose = null; });
  const advance = async ms => { for (let left = ms; left > 0; left -= 50) await page.clock.runFor(50); };
  await page.evaluate(() => document.querySelector('.city-roam-entry').click());
  for (let i = 0; i < 200 && !(await page.evaluate(() => window.__debug.promoRoam?.()?.point)); i++) {
    await advance(100);
    await page.waitForTimeout(50);
  }
  await advance(1500);
  console.log('光束', await setBeam(page, false));
  // 停到隧道入口，车头朝向公园（航向按 atan2(dx, dz) 计）。
  const start = await page.evaluate(({ point, heading }) => {
    const debug = window.__debug;
    if (!debug.roamChaseMove('stadium', { heading, offset: [0, 0] })) return null;
    const parked = debug.promoRoam().point;
    debug.roamChaseMove('stadium', { heading, offset: point.map((v, axis) => v - parked[axis]) });
    debug.promoCamera('low');
    return debug.promoRoam().point;
  }, { point: [186, -182], heading: Math.atan2(280, -245) });
  console.log('起点', start);
  await advance(600);
  const take = await createTake(page, takesDir + 'roam-' + takeId + '.mp4');
  let next = 0;
  const trace = [];
  await take.hold(seconds, async t => {
    while (next < script.length && script[next][0] <= t + 1e-6) {
      const [kind, value] = script[next++][1].split(':');
      if (kind === 'camera') await page.evaluate(v => window.__debug.promoCamera(v), value);
      else await page.keyboard[kind](value);
    }
    if (Math.round(t * FPS) % 30 === 0) {
      const r = await page.evaluate(() => window.__debug.promoRoam());
      trace.push([t.toFixed(1), r.point.map(Math.round).join(','), Math.round(r.speed ?? 0), r.flight ? 'air' : '', r.roll ? 'roll' : ''].join(' '));
    }
  });
  await take.close();
  console.log(trace.join('\n'));
} finally {
  await browser.close();
}
