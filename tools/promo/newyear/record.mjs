// 录制跨年短片的镜头。用法 node record.mjs <镜头,逗号分隔> [起,止（片内秒，可只录一段）] [输出后缀]
import { createTake, FPS } from '../xmas/engine.mjs';
import { mkdirSync } from 'node:fs';
import { openNight, place, seekNight } from './session.mjs';
import { shots } from './shots.mjs';

export const takes = new URL('../../../output/promo/newyear/takes/', import.meta.url).pathname;
mkdirSync(takes, { recursive: true });
const { browser, page } = await openNight();
try {
  for (const id of process.argv[2].split(',')) {
    const { from, to, fov, path } = shots[id];
    const at = t => place(page, t, path((t - from) / (to - from)), fov);
    const take = await createTake(page, takes + id + '.mp4', { speed: 1 });
    await seekNight(page, from - .6);
    for (let i = 0; i < 20; i++) { await at(from); await take.idle(30); }
    const started = Date.now();
    await take.hold(to - from, t => at(from + t));
    await take.close();
    console.log(id, take.frames, '帧', ((Date.now() - started) / take.frames).toFixed(0), 'ms/帧', FPS);
  }
} finally { await browser.close(); }
