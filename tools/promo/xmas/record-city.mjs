// 录制城里的圣诞镜头：每段一条拍次，镜头逐帧摆放，环境动画按 1.25 倍速推进。
// 用法：node tools/promo/xmas/record-city.mjs [段落id,逗号分隔]
import { launch, openCity, cleanCss, setBeam, installPoseHook, takesDir } from './lib.mjs';
import { cameraPath, createTake } from './engine.mjs';


// 绕 center 的竖轴转动，生成环绕关键帧。
function orbit(center, from, angles, heights, radii) {
  const dx = from[0] - center[0], dz = from[2] - center[2];
  const base = Math.atan2(dz, dx), r0 = Math.hypot(dx, dz);
  return angles.map((a, i) => [center[0] + Math.cos(base + a) * r0 * radii[i], heights[i], center[2] + Math.sin(base + a) * r0 * radii[i]]);
}

const tree = [632, 0, -386];
export const cityShots = {
  // 全景：从港口一侧高空环绕整座城市，公园的大树在画面中央发光。
  pano: { seconds: 9, beam: true, path: cameraPath(
    orbit([250, 0, -300], [1900, 1100, 1000], [0, -.2, -.4, -.6], [1100, 980, 860, 760], [1, .96, .92, .88]),
    [[250, 0, -300], [300, 0, -320], [360, 10, -340], [420, 20, -360]], 'linear') },
  // 从城市上空俯冲到中央公园的账本圣诞树。
  descend: { seconds: 7.5, path: cameraPath(
    [[1350, 820, 700], [1000, 360, 20], [780, 130, -270], [745, 95, -300]],
    [[300, 0, -300], [560, 30, -370], [632, 58, -386], [632, 62, -386]], 'easeInOut') },
  // 绕树半圈，仰看树顶的星。
  tree: { seconds: 7, path: cameraPath(
    orbit(tree, [745, 0, -300], [0, .35, .7, 1.05], [95, 70, 50, 38], [1, .9, .82, .76]),
    [[632, 62, -386], [632, 66, -386], [632, 70, -386], [632, 74, -386]], 'linear') },
  // 冰场和雪人：低机位横移，避开大树。
  rink: { seconds: 6.5, path: cameraPath(
    [[612, 24, -322], [585, 22, -320], [555, 21, -322]],
    [[565, 1, -392], [566, 0, -388], [570, 0, -380]], 'linear') },
  // 穿过体育场通往公园的灯光隧道，出口抬头望向大树。
  tunnel: { seconds: 7.5, path: cameraPath(
    [[180, 6, -185], [300, 6, -292], [420, 6, -397], [486, 6.5, -455], [532, 19, -480]],
    [[330, 6, -318], [460, 6.5, -430], [560, 8, -505], [640, 30, -430], [632, 55, -386]], 'smooth') },
  // 市集区的圣诞木屋市集，镜头摇臂下降。
  market: { seconds: 7, path: cameraPath(
    [[1045, 125, 285], [1000, 70, 210], [965, 34, 155]],
    [[900, 10, 60], [895, 9, 55], [890, 8, 50]], 'out') },
  // 推近公园里的圣诞小屋，停在门前。
  house: { seconds: 6.5, path: cameraPath(
    [[705, 48, -255], [650, 22, -298], [628, 8, -323]],
    [[622, 10, -345], [622, 6, -342], [622, 4.5, -340]], 'easeInOut') },
  // 贴着冰面看溜冰的人，大树在背后。
  rinkLow: { seconds: 6.5, path: cameraPath(
    [[606, 5, -368], [592, 4.5, -362], [576, 4.5, -357]],
    [[560, 2.5, -394], [556, 2.5, -396], [552, 2.5, -396]], 'linear') },
  // 结尾：从小屋上方拉升，回到整座城市的夜景。
  finale: { seconds: 7.5, beam: true, path: cameraPath(
    [[660, 30, -300], [820, 260, -40], [1200, 700, 500], [1600, 980, 950]],
    [[628, 30, -386], [560, 20, -380], [400, 0, -340], [250, 0, -300]], 'easeInOut') },
};

const requested = process.argv[2]?.split(',') ?? Object.keys(cityShots);
const take = process.argv[3] ?? '1';
const { browser, page } = await launch();
try {
  await openCity(page);
  await page.addStyleTag({ content: cleanCss });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 200));
  await installPoseHook(page);
  // 控制器目标跟着走（细节层级和标注按它计算），最终机位由渲染前钩子摆放。
  const place = (u, path) => page.evaluate(([p, t]) => { window.__debug.xmasView(p, t); window.__xvPose = { pos: p, target: t }; }, path(u));
  for (const id of requested) {
    const shot = cityShots[id];
    console.log(id, '光束', shot.beam ? '保留' : '隐藏', await setBeam(page, Boolean(shot.beam)));
    await place(0, shot.path);
    const recorder = await createTake(page, takesDir + id + '-' + take + '.mp4');
    // 先在首帧机位推进一小段，让细节层级和灯光状态就位。
    for (let i = 0; i < 20; i++) { await place(0, shot.path); await recorder.idle(30); }
    const started = Date.now();
    await recorder.hold(shot.seconds, t => place(t / shot.seconds, shot.path));
    await recorder.close();
    console.log(id, recorder.frames, '帧', ((Date.now() - started) / recorder.frames).toFixed(0), 'ms/帧');
  }
} finally {
  await browser.close();
}
