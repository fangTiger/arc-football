// 录制推文宣传视频（约 1 分钟，1920×1080）：按分镜自动操作页面，展示点击球员、查地址、关系图、球场布局、时间轴回放与明细
// 用法：npm run build && node tools/record-promo.mjs [地址]
// 画面全部来自主网实时数据；指针、点击波纹和字幕是录制时临时注入页面的覆盖层，不改产品代码
// 声音：背景音乐直接取站内曲目文件（公版录音），叠加页面实时音效（页面内音乐关闭，避免重复）
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const ADDR = (process.argv[2] || '0x2f1c53be84a0db9d21ebdc3896ea5cb1ad6d8a9a').toLowerCase();
const BGM = root + 'public/audio/when-the-saints.mp3', BGM_END = 173.2; // 曲子在 173 秒左右自然收尾，视频结尾与之对齐
const out = root + 'media/', tmp = out + '.frames-promo/';
mkdirSync(out, { recursive: true }); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
mkdirSync(root + 'log', { recursive: true });
const logFile = root + `log/record-promo_${new Date().toISOString().slice(0, 10)}.log`;
const log = (...a) => { const l = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); console.log(l); appendFileSync(logFile, l + '\n'); };

// 视口 1600×900、1.2 倍像素 = 1920×1080；这个宽度下计分板与右上角状态不重叠，文字也够大
const VW = 1600, VH = 900, DPR = 1.2;

const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '8946', '--strictPort'], { cwd: root, stdio: 'pipe' });
await new Promise((res) => { server.stdout.on('data', (d) => /Local/.test(d) && res()); setTimeout(res, 5000); });
const chrome = homedir() + '/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

// 覆盖层：假指针、点击波纹、字幕（只存在于录制页面）
const OVERLAY = () => {
  const css = document.createElement('style');
  css.textContent = `
  #rec-cursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;transform:translate(800px,560px);transition:transform .55s cubic-bezier(.45,.05,.25,1);filter:drop-shadow(0 2px 4px rgba(0,0,0,.6))}
  .rec-ripple{position:fixed;z-index:2147483646;pointer-events:none;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid #7fe3ff;animation:recRip .55s ease-out forwards}
  @keyframes recRip{from{transform:scale(.3);opacity:1}to{transform:scale(1.5);opacity:0}}
  #rec-cap{position:fixed;left:50%;bottom:86px;z-index:2147483645;pointer-events:none;transform:translate(-50%,14px);opacity:0;transition:opacity .35s,transform .35s;
    font:600 26px/1.25 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.3px;color:#fff;white-space:nowrap;
    padding:12px 26px;border-radius:999px;background:rgba(5,14,20,.82);border:1px solid rgba(127,227,255,.4);box-shadow:0 10px 40px rgba(0,0,0,.45);backdrop-filter:blur(10px)}
  #rec-cap.top{bottom:auto;top:96px}
  #rec-cap.on{opacity:1;transform:translate(-50%,0)}
  #rec-cap b{color:#7fe3ff;font-weight:700}`;
  document.head.append(css);
  const c = document.createElement('div'); c.id = 'rec-cursor';
  c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7.5 19 2.6-7.7L21 10.7z" fill="#fff" stroke="#0b1a22" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const cap = document.createElement('div'); cap.id = 'rec-cap';
  document.body.append(c, cap);
  window.__rec = window.__rec || {};
  window.__rec.move = (x, y, ms = 550) => { c.style.transitionDuration = ms + 'ms'; c.style.transform = `translate(${x - 3}px,${y - 2}px)`; };
  window.__rec.ripple = (x, y) => { const r = document.createElement('div'); r.className = 'rec-ripple'; r.style.left = x + 'px'; r.style.top = y + 'px'; document.body.append(r); setTimeout(() => r.remove(), 700); };
  window.__rec.cap = (html, pos = '') => { if (!html) { cap.classList.remove('on'); return; } cap.className = pos; cap.innerHTML = html; void cap.offsetWidth; cap.classList.add('on'); };
};

try {
  const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR });
  page.on('pageerror', (e) => log('[页面错误]', e.message));
  await page.goto('http://127.0.0.1:8946/?tv&lang=en', { waitUntil: 'load' });
  await page.evaluate(OVERLAY);
  const running = () => page.waitForFunction(() => window.__debug?.state().audio.running, null, { timeout: 4000 }).then(() => true, () => false);
  if (!(await running())) { await page.mouse.click(800, 560); if (!(await running())) throw new Error('声音没有启动'); }
  // 页面音乐关掉，只留实时音效；背景音乐后期用曲目文件混入
  await page.evaluate(() => { if (window.__debug.state().audio.music) document.getElementById('musicBtn').click(); });
  // 等到真的有转账上场再开录，开场就有球在动
  await page.waitForFunction(() => window.__debug.state().seen >= 3, null, { timeout: 60000 }).catch(() => log('等待上场超时，直接开录'));

  // 指针工具：移动到元素中心（或坐标），可选点击
  let cur = [800, 560];
  const point = async (target) => {
    if (Array.isArray(target)) return target;
    const loc = typeof target === 'string' ? page.locator(target).first() : target;
    const b = await loc.boundingBox(); if (!b) throw new Error('找不到元素：' + target);
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const moveTo = async (target, ms = 550) => {
    const [x, y] = await point(target); cur = [x, y];
    await page.evaluate(([x, y, ms]) => window.__rec.move(x, y, ms), [x, y, ms]);
    await page.mouse.move(x, y, { steps: 6 }); await page.waitForTimeout(ms + 60);
    return [x, y];
  };
  const click = async (target, ms = 550) => {
    const [x, y] = await moveTo(target, ms);
    await page.evaluate(([x, y]) => window.__rec.ripple(x, y), [x, y]);
    await page.mouse.click(x, y); await page.waitForTimeout(120);
  };
  const cap = (html, pos) => page.evaluate(([h, p]) => window.__rec.cap(h, p), [html, pos]);

  // 画面：CDP 截帧（带时间戳）
  const cdp = await page.context().newCDPSession(page);
  const frames = []; let capturing = true;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    if (!capturing) return; // 停止截帧后晚到的帧直接丢弃
    const f = tmp + String(frames.length).padStart(5, '0') + '.jpg';
    writeFileSync(f, Buffer.from(data, 'base64')); frames.push({ f, ts: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  // 实时音效：页面内 MediaRecorder 录混音输出
  await page.evaluate(() => {
    const rec = new MediaRecorder(window.__debug.audioTap(), { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
    const chunks = []; rec.ondataavailable = (e) => chunks.push(e.data);
    Object.assign(window.__rec, { rec, chunks, start: 0 }); rec.onstart = () => { window.__rec.start = Date.now() / 1000; }; rec.start();
  });
  const T0 = Date.now();
  const mark = (name) => log(`[${((Date.now() - T0) / 1000).toFixed(1)}s] ${name}`);
  const wait = (ms) => page.waitForTimeout(ms);

  // ---------- 分镜 ----------
  const L = () => page.evaluate(() => window.__debug.lookup());

  // 1. TV 模式开场：每个动作都是一笔真实转账
  mark('开场');
  await wait(500); await cap('Every play is a <b>real USDC transfer</b> on Arc');
  await wait(4300); await cap('');
  await wait(400); await page.keyboard.press('t'); await wait(900);

  // 2. 点开一笔上场动作：镜头推到球员，弹出转账详情
  mark('点击球员');
  const rowIdx = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#rows .row')].slice(0, 5);
    const amt = (r) => Number((r.textContent.match(/[\d,]+(\.\d+)?/) || ['0'])[0].replace(/,/g, ''));
    let best = 0; rows.forEach((r, i) => { if (amt(r) > amt(rows[best])) best = i; }); return best;
  });
  await click(page.locator('#rows .row').nth(rowIdx));
  await cap('Tap any play: the <b>player</b> and the <b>transfer</b> behind it');
  await wait(3600);

  // 3. 详情卡里点"Graph"，直接看这名球员（地址）的往来
  mark('从详情卡打开图谱');
  await click(page.locator('#card button', { hasText: 'Graph' }).nth(1));
  await cap('Every player is a <b>real address</b>');
  await wait(1400); await page.keyboard.press('Escape'); // 关掉详情卡，免得挡住后面的图谱
  await wait(1100);

  // 4. 搜索任意地址
  mark('搜索地址');
  await cap('Search <b>any address</b>');
  await click('#lookup input');
  await page.keyboard.press('Meta+A'); await page.keyboard.press('Backspace');
  await page.keyboard.type(ADDR, { delay: 16 });
  await wait(250); await click(page.locator('#lookup button', { hasText: 'Search' }), 350);
  await page.waitForFunction((a) => { const l = window.__debug.lookup(); return l.addr === a && l.scan?.status === 'done' && l.nodes > 5; }, ADDR, { timeout: 30000 });
  await wait(900);

  // 5. 展开大图：关系图谱，放大，点节点并展开它的邻居
  mark('关系图谱');
  await click('#lookup [data-action="full-view"]');
  await cap('Its <b>pass map</b>: every counterparty, colored by team', 'top');
  await wait(1700);
  // 点一个往来金额最大的对手方节点，右侧显示它的队伍、位置和往来汇总
  const nodeId = await page.evaluate((center) => {
    let best = null, bestR = 0;
    for (const n of document.querySelectorAll('#lookup .pass-node[aria-hidden="false"]')) {
      if (n.dataset.node === center || !/^0x/.test(n.dataset.node || '')) continue;
      const r = Number(n.querySelector('circle')?.getAttribute('r') || 0);
      if (r > bestR) { bestR = r; best = n.dataset.node; }
    }
    return best;
  }, ADDR);
  if (nodeId) {
    await click(page.locator(`#lookup .pass-node[data-node="${nodeId}"]`));
    await cap('Tap any node: <b>team, seat and history</b>', 'top');
    await wait(2600);
  } else log('没有合适的节点可点');

  // 6. 时间轴回放：关系网络如何一步步长出来
  mark('时间轴回放');
  await cap('<b>Replay</b> how the network grew', 'top');
  await click('#lookup [data-action="timeline-start"]', 450);
  await click('#lookup [data-action="timeline-speed"]', 350);
  await click('#lookup [data-action="timeline-play"]', 350);
  await page.waitForFunction(() => { const t = window.__debug.lookup().timeline; return !t.playing && t.latest; }, null, { timeout: 16000 }).catch(() => log('回放未在预期时间内结束'));
  await wait(500);

  // 7. 球场布局：对手方回到各自 4-3-3 的位置，再快速回放一遍
  mark('球场布局');
  await click('#lookup [data-layout="pitch"]');
  await cap('<b>Pitch view</b>: every counterparty takes a seat in the 4-3-3', 'top');
  await wait(2600);
  await click('#lookup [data-action="timeline-start"]', 450);
  await click('#lookup [data-action="timeline-speed"]', 350); // 2× → 4×
  await click('#lookup [data-action="timeline-play"]', 350);
  await page.waitForFunction(() => { const t = window.__debug.lookup().timeline; return !t.playing && t.latest; }, null, { timeout: 10000 }).catch(() => log('球场回放未在预期时间内结束'));
  await wait(900);

  // 8. 明细表：每一笔都能点开
  mark('转账明细');
  await cap('');
  const firstRow = page.locator('#lookup [data-ledger-row]').first();
  await moveTo(firstRow, 500).catch(() => {});
  await firstRow.scrollIntoViewIfNeeded(); await wait(500);
  await cap('Every transfer, <b>one click away</b>', 'top');
  await click(firstRow, 400);
  await wait(3200);

  // 9. 收尾：关掉面板，回到 TV 模式的球场
  mark('收尾');
  await cap('');
  await page.keyboard.press('Escape'); await wait(250);
  await page.keyboard.press('Escape'); await wait(250);
  await page.keyboard.press('Escape'); await wait(300);
  await moveTo([VW - 40, VH - 30], 400);
  await page.keyboard.press('t'); await wait(800);
  await cap('<b>Night Match</b> · built on Arc · live USDC, played as football');
  await wait(4300); await cap(''); await wait(900);
  mark('结束');

  // ---------- 收尾与合成 ----------
  const audioB64 = await page.evaluate(() => new Promise((res) => {
    const { rec, chunks } = window.__rec;
    rec.onstop = async () => { const buf = await new Blob(chunks).arrayBuffer(); let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); res(btoa(s)); };
    rec.stop();
  }));
  const audioStart = await page.evaluate(() => window.__rec.start);
  capturing = false; await cdp.send('Page.stopScreencast');
  const st = await page.evaluate(() => window.__debug.state());
  log(`录制完成：帧数 ${frames.length}，读到转账 ${st.totalRead}，上场 ${st.seen}，比分 ${st.score.join(':')}，fps ${st.fps}`);
  writeFileSync(tmp + 'sfx.webm', Buffer.from(audioB64, 'base64'));

  // 按真实时间戳给每帧时长，输出 30fps 恒定帧率
  const first = frames[0].ts, DUR = +(frames.at(-1).ts - first).toFixed(2);
  let list = '';
  frames.forEach((fr, i) => { const d = (frames[i + 1]?.ts ?? fr.ts + 1 / 30) - fr.ts; list += `file '${fr.f}'\nduration ${Math.max(0.001, d).toFixed(4)}\n`; });
  list += `file '${frames.at(-1).f}'\n`;
  writeFileSync(tmp + 'list.txt', list);
  const offset = (audioStart - first).toFixed(3);
  const bgmStart = Math.max(0, BGM_END - DUR).toFixed(2); // 让曲子的结尾落在视频结尾
  const dst = out + `arc-night-match-promo-${Math.round(DUR)}s.mp4`;
  execFileSync('ffmpeg', ['-v', 'error', '-y',
    '-f', 'concat', '-safe', '0', '-i', tmp + 'list.txt',
    '-ss', bgmStart, '-i', BGM,
    '-itsoffset', offset, '-i', tmp + 'sfx.webm',
    '-filter_complex',
    `[1:a]volume=0.95,afade=t=in:d=0.8[m];[2:a]volume=0.5[s];[m][s]amix=inputs=2:normalize=0:duration=first,afade=t=out:st=${(DUR - 1.8).toFixed(2)}:d=1.8,alimiter=limit=0.95[a];` +
    `[0:v]fps=30,scale=1920:1080:flags=lanczos,format=yuv420p,fade=t=in:d=0.4,fade=t=out:st=${(DUR - 0.6).toFixed(2)}:d=0.6[v]`,
    '-map', '[v]', '-map', '[a]', '-t', String(DUR),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', dst]);
  log('已输出', dst, `（时长 ${DUR}s，音效偏移 ${offset}s，音乐起点 ${bgmStart}s）`);
  rmSync(tmp, { recursive: true, force: true });
} finally {
  await browser.close(); server.kill();
}
