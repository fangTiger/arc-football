// 录制 30 秒宣传视频：headless Chrome（真实 GPU）+ CDP 截帧 + 页面内录制混音输出，ffmpeg 合成 H.264/AAC MP4
// 用法：npm run build && node tools/record-video.mjs [mainnet|testnet] [秒数]
// 画面全部来自实时链上数据，不注入任何构造的转账
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const NET = process.argv[2] === 'testnet' ? 'testnet' : 'mainnet', SECS = Number(process.argv[3] || 30);
const out = root + 'media/', tmp = out + `.frames-${NET}/`;
mkdirSync(out, { recursive: true }); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
mkdirSync(root + 'log', { recursive: true });
const logFile = root + `log/record_${new Date().toISOString().slice(0, 10)}.log`;
const log = (...a) => { const l = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); console.log(l); appendFileSync(logFile, l + '\n'); };

const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '8944', '--strictPort'], { cwd: root, stdio: 'pipe' });
await new Promise((res) => { server.stdout.on('data', (d) => /Local/.test(d) && res()); setTimeout(res, 4000); });
const chrome = homedir() + '/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
  page.on('pageerror', (e) => log('[页面错误]', e.message));
  const url = `http://127.0.0.1:8944/?tv&lang=en${NET === 'testnet' ? '&net=testnet' : ''}`;
  await page.goto(url, { waitUntil: 'load' });
  // 启动参数已放开自动播放，正常会直接出声；万一没有，再在草皮中央点一下（避开右下角的网络切换链接）
  const running = () => page.waitForFunction(() => window.__debug?.state().audio.running, null, { timeout: 4000 }).then(() => true, () => false);
  if (!(await running())) { await page.mouse.click(640, 430); if (!(await running())) throw new Error('声音没有启动'); }
  if (!page.url().includes(NET === 'testnet' ? 'net=testnet' : 'tv')) throw new Error('页面被意外导航：' + page.url());

  // 画面：CDP 截帧（带时间戳）
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const f = tmp + String(frames.length).padStart(5, '0') + '.jpg';
    writeFileSync(f, Buffer.from(data, 'base64')); frames.push({ f, ts: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  // 声音：页面内 MediaRecorder 录混音输出
  await page.evaluate(() => {
    const rec = new MediaRecorder(window.__debug.audioTap(), { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
    const chunks = []; rec.ondataavailable = (e) => chunks.push(e.data);
    window.__rec = { rec, chunks, start: 0 }; rec.onstart = () => { window.__rec.start = Date.now() / 1000; }; rec.start();
  });

  // 镜头脚本：前半段 TV 模式（拼图举起 + 比赛），之后打开完整界面并点开一笔转账的详情卡
  const t0 = Date.now();
  const at = async (sec) => { const w = sec * 1000 - (Date.now() - t0); if (w > 0) await page.waitForTimeout(w); };
  await at(SECS * 0.5); await page.keyboard.press('t');
  await at(SECS * 0.6);
  await page.click('#rows .row', { timeout: 2500 }).catch(() => log('还没有上场动作，跳过详情卡'));
  await at(SECS + 0.6);

  const audioB64 = await page.evaluate(() => new Promise((res) => {
    const { rec, chunks } = window.__rec;
    rec.onstop = async () => { const buf = await new Blob(chunks).arrayBuffer(); let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); res(btoa(s)); };
    rec.stop();
  }));
  const audioStart = await page.evaluate(() => window.__rec.start);
  await cdp.send('Page.stopScreencast');
  const st = await page.evaluate(() => window.__debug.state());
  log(`录制 ${NET}：帧数 ${frames.length}，读到转账 ${st.totalRead}，上场 ${st.seen}，比分 ${st.score.join(':')}，曲目 ${st.audio.track}，fps ${st.fps}`);
  writeFileSync(tmp + 'audio.webm', Buffer.from(audioB64, 'base64'));

  // 合成：按真实时间戳给每帧时长，输出 30fps 恒定帧率
  const first = frames[0].ts;
  let list = '';
  frames.forEach((fr, i) => { const d = (frames[i + 1]?.ts ?? fr.ts + 1 / 30) - fr.ts; list += `file '${fr.f}'\nduration ${Math.max(0.001, d).toFixed(4)}\n`; });
  list += `file '${frames.at(-1).f}'\n`;
  writeFileSync(tmp + 'list.txt', list);
  const offset = (audioStart - first).toFixed(3); // 声音比第一帧晚开始的秒数
  const dst = out + `arc-night-match-${NET}-${SECS}s.mp4`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', tmp + 'list.txt', '-itsoffset', offset, '-i', tmp + 'audio.webm',
    '-t', String(SECS), '-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high',
    '-af', `afade=t=in:d=0.5,afade=t=out:st=${SECS - 1.2}:d=1.2`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', dst]);
  log('已输出', dst, `（音画偏移 ${offset}s）`);
  rmSync(tmp, { recursive: true, force: true });
} finally {
  await browser.close(); server.kill();
}
