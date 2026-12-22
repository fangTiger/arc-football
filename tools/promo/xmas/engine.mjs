// 逐帧录制引擎：页面时钟由 Playwright 接管，每帧推进固定虚拟时间后截图，
// 画面速度与机器性能无关，成片恒为 60 帧、不掉帧。
import { spawn } from 'node:child_process';
import { CatmullRomCurve3, Vector3 } from 'three';

export const FPS = 60;

// CSS 动画与过渡不走 JS 时钟，按虚拟时间逐帧手动推进。
const animationSync = () => {
  if (window.__xv) return;
  const starts = new WeakMap();
  window.__xv = {
    t: 0,
    step(dt) {
      this.t += dt;
      for (const animation of document.getAnimations()) {
        let start = starts.get(animation);
        if (start === undefined) {
          start = this.t - (animation.currentTime ?? 0);
          starts.set(animation, start);
        }
        const local = this.t - start;
        const end = animation.effect?.getComputedTiming().endTime;
        if (Number.isFinite(end) && local >= end) {
          if (animation.playState !== 'finished') animation.finish();
          continue;
        }
        if (animation.playState === 'running') animation.pause();
        animation.currentTime = local;
      }
    },
  };
};

export async function createTake(page, file, { speed = 1.25, quality = 92 } = {}) {
  const cdp = await page.context().newCDPSession(page);
  await page.evaluate(animationSync);
  const ffmpeg = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS),
    '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-pix_fmt', 'yuv420p',
    '-r', String(FPS), file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = new Promise((resolve, reject) => ffmpeg.on('close', code => code ? reject(new Error('ffmpeg 退出码 ' + code)) : resolve()));
  let frames = 0;
  const dt = 1000 / FPS * speed;
  const take = {
    get frames() { return frames; },
    get seconds() { return frames / FPS; },
    speed,
    // 只推进虚拟时间、不出帧，用于等待加载或跳过无用片段。
    async idle(ms) {
      for (let left = ms; left > 0; left -= 50) {
        const step = Math.min(50, left);
        await page.clock.runFor(step);
        await page.evaluate(step => window.__xv.step(step), step);
      }
    },
    // 推进一帧并写入成片；before 在推进前执行，用于逐帧摆放镜头。
    async frame(before) {
      if (before) await before(frames / FPS);
      await page.clock.runFor(dt);
      await page.evaluate(step => window.__xv.step(step), dt);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true });
      const chunk = Buffer.from(data, 'base64');
      if (!ffmpeg.stdin.write(chunk)) await new Promise(resolve => ffmpeg.stdin.once('drain', resolve));
      frames++;
    },
    async hold(seconds, before) {
      const until = frames + Math.round(seconds * FPS);
      while (frames < until) await take.frame(before);
    },
    async close() {
      ffmpeg.stdin.end();
      await closed;
      await cdp.detach().catch(() => {});
    },
  };
  return take;
}

const smooth = u => u * u * (3 - 2 * u);
const easeInOut = u => u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
export const easings = { linear: u => u, smooth, easeInOut, out: u => 1 - (1 - u) ** 3 };

// 镜头路径：位置与目标各走一条 Catmull-Rom 曲线，按缓动取样。
export function cameraPath(positions, targets, ease = 'smooth') {
  const curve = points => points.length === 1 ? { getPoint: () => new Vector3(...points[0]) }
    : new CatmullRomCurve3(points.map(p => new Vector3(...p)), false, 'centripetal');
  const p = curve(positions), t = curve(targets), e = easings[ease];
  return u => {
    const k = e(Math.min(1, Math.max(0, u)));
    return [p.getPoint(k).toArray(), t.getPoint(k).toArray()];
  };
}
