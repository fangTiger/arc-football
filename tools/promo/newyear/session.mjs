// 打开跨年夜的城市，并把虚拟时钟对准片内指定时刻。
import { launch, openCity, cleanCss, setBeam, installPoseHook } from '../xmas/lib.mjs';
import { installFireworks } from './fireworks.mjs';
import { MIDNIGHT, schedule } from './shots.mjs';

export async function openNight() {
  const session = await launch();
  const { page } = session;
  await openCity(page, '&season-date=2026-12-31T23:57:00', false);
  await page.addStyleTag({ content: cleanCss + '\n#gl{filter:brightness(var(--xv-light,1))!important}' });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 200));
  await installPoseHook(page);
  await setBeam(page, false);
  // 线上天空是暮色；跨年夜压成深蓝，只保留地平线上一点城市光。
  await page.evaluate(() => {
    for (const scene of window.__xvScenes) scene.traverse(o => {
      if (o.name !== 'city-sky') return;
      const { hor, warm, mid, top, wk } = o.material.uniforms;
      hor.value.multiplyScalar(.3); warm.value.multiplyScalar(.4); mid.value.multiplyScalar(.3); top.value.multiplyScalar(.35);
      wk.value *= .45;
    });
  });
  // 烟花会以压暗后的天空为基准做闪光，所以放在压暗之后安装。
  await page.evaluate(installFireworks, schedule);
  return session;
}

// 把节日时钟设到片内 t 秒，午夜演出按真实速度接着走。
export const seekNight = (page, t) => page.evaluate(ms => {
  const date = new Date(new Date(2027, 0, 1).getTime() + ms), two = v => String(v).padStart(2, '0');
  window.__debug.season(`${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}.${String(date.getMilliseconds()).padStart(3, '0')}`);
}, (t - MIDNIGHT) * 1000);

// 倒数时全城渐暗，零点瞬间亮起。
export const cityLight = t => t < MIDNIGHT ? 1 - .28 * Math.min(1, Math.max(0, (t - 3) / 6)) : Math.min(1, .72 + (t - MIDNIGHT) / .5);

export const place = (page, t, [pos, target], fov) => page.evaluate(([t, pos, target, fov, light]) => {
  window.__debug.xmasView(pos, target);
  window.__xvPose = { pos, target, fov };
  const { flash } = window.__xvFireworks(t, pos);
  document.documentElement.style.setProperty('--xv-light', light * (1 + flash * .12));
}, [t - MIDNIGHT, pos, target, fov, cityLight(t)]);
