// 勘景：一次出多张机位静帧。用法 node scout.mjs <输出目录> <机位 JSON 文件> [起,止]
import { readFileSync } from 'node:fs';
import { createTake } from '../xmas/engine.mjs';
import { openNight, place, seekNight } from './session.mjs';
const [out, file, range] = process.argv.slice(2);
const views = JSON.parse(readFileSync(file)).slice(...(range?.split(',').map(Number) ?? []));
const { browser, page } = await openNight();
try {
  const take = await createTake(page, `${out}/scout-${process.pid}.mp4`);
  for (const { id, t, pos, target, fov } of views) {
    await take.frame();
    await seekNight(page, t);
    for (let i = 0; i < 12; i++) { await place(page, t, [pos, target], fov); await take.idle(30); }
    await page.screenshot({ path: `${out}/${id}.jpg`, type: 'jpeg', quality: 88 });
    console.log(id, await page.evaluate(() => { for (const s of window.__xvScenes) { let p; s.traverse(o => { if (o.geometry?.type === 'IcosahedronGeometry' && o.geometry.parameters.radius === 3.6) p = o; }); if (p) return p.getWorldPosition(p.position.clone()).toArray(); } }));
  }
  await take.close();
} finally { await browser.close(); }
