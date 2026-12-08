import { chromium } from 'playwright';
const venues = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'] });
for (const id of venues) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto(`http://127.0.0.1:8960/?place=${id}&lang=zh`);
  await p.waitForTimeout(6000); if (!(await p.evaluate(() => window.__debug?.audio?.()?.running))) { console.log(id, 'not running', JSON.stringify(await p.evaluate(() => window.__debug?.audio?.()))); await p.mouse.click(5, 450); await p.waitForTimeout(1500); }
  const music = await p.evaluate(() => window.__debug.audio());
  await p.waitForTimeout(10000);
  const r = await p.evaluate(async () => {
    const stream = window.__debug.audioTap();
    const ctx = new AudioContext(); await ctx.resume();
    const an = ctx.createAnalyser(); an.fftSize = 4096;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize), rms = []; let peak = 0;
    for (let i = 0; i < 200; i++) {
      await new Promise(r => setTimeout(r, 100));
      an.getFloatTimeDomainData(buf);
      let s = 0; for (const v of buf) { s += v * v; peak = Math.max(peak, Math.abs(v)); }
      rms.push(Math.sqrt(s / buf.length));
    }
    const db = v => v > 0 ? 20 * Math.log10(v) : -120;
    rms.sort((a, b) => a - b);
    return { median: db(rms[100]).toFixed(1), p95: db(rms[190]).toFixed(1), max: db(rms[199]).toFixed(1), peak: db(peak).toFixed(1) };
  });
  console.log(id.padEnd(11), JSON.stringify(r), 'music:', music.music ?? music.musicEnabled);
  await p.close();
}
await b.close();
