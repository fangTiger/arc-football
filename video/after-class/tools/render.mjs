// 逐帧渲染：本地静态服务 + Playwright 无头 Chromium 截图 → FFmpeg 编码
// 用法：
//   VLANG=zh EP=ep01-here node tools/render.mjs --stills 3,12.5,40           截取指定时刻 PNG 到 out/stills/
//   VLANG=zh EP=ep01-here node tools/render.mjs --video [--fps 60] [--scale 2] [--from 0 --to 30] [--workers 4] [--resume] [--nosub]
//   --nosub：不烧字幕（放映厅用，字幕由播放器显示），输出 video_silent_clean.mp4
//   --look 1：旧版平面背景（默认是 look 2 新风格，见 src/look.js），中间文件加后缀 _look1
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
// Playwright 查找顺序：环境变量 WPE_PLAYWRIGHT（模块文件路径）→ 项目里安装的 playwright → @playwright/test
async function loadChromium() {
  const tries = [process.env.WPE_PLAYWRIGHT, 'playwright', '@playwright/test'].filter(Boolean)
  for (const m of tries) { try { return (await import(m)).chromium } catch {} }
  throw new Error('找不到 Playwright：在项目里 npm i -D playwright && npx playwright install chromium，或设置 WPE_PLAYWRIGHT')
}
const chromium = await loadChromium()

const ROOT = path.resolve(new URL('..', import.meta.url).pathname)
const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => { if (x.startsWith('--')) a.push([x.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]); return a }, []))
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.woff': 'font/woff', '.woff2': 'font/woff2', '.webm': 'video/webm' }
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end() }
  const stat = fs.statSync(f), type = MIME[path.extname(f)] || 'application/octet-stream'
  const range = req.headers.range
  if (range) {   // 视频拖动需要 Range 支持
    const [a, b] = range.replace('bytes=', '').split('-'); const start = +a, end = b ? +b : stat.size - 1
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 })
    return fs.createReadStream(f, { start, end }).pipe(res)
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes' }); fs.createReadStream(f).pipe(res)
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const EP = process.env.EP || 'ep01-here', LANG = process.env.VLANG || 'zh'
const OUTD = path.join(ROOT, 'out', EP, LANG)
const URL0 = `http://127.0.0.1:${server.address().port}/index.html?ep=${EP}&lang=${LANG}${args.cover ? "&cover=1" : ""}${args.nosub ? "&nosub=1" : ""}${args.look ? "&look=" + args.look : ""}`
const TAG = (args.nosub ? '_clean' : '') + (args.look ? '_look' + args.look : '')  // 无字幕版的中间文件与成品分开放
const scale = +(args.scale || 1)
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--force-color-profile=srgb'] })
async function openPage() {
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale })).newPage()
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[页面]', m.text()) })
  page.on('pageerror', e => console.log('[页面错误]', e.message))
  await page.goto(URL0); await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 })
  return page
}
if (args.stills) {
  fs.mkdirSync(path.join(OUTD, 'stills'), { recursive: true })
  const page = await openPage()
  for (const t of String(args.stills).split(',').map(Number)) {
    await page.evaluate(t => window.seek(t), t)
    const f = path.join(OUTD, `stills/t${t.toFixed(1).padStart(6, '0')}.png`)
    await page.screenshot({ path: f }); console.log(f)
  }
} else if (args.video) {
  // 分段并行渲染；--resume 时只补每段缺的帧（中途崩溃后续渲），截图失败会重开页面重试
  const fps = +(args.fps || 60), workers = +(args.workers || 4)
  const page0 = await openPage(); const DUR = await page0.evaluate(() => window.DURATION); await page0.close()
  const from = +(args.from || 0), to = Math.min(+(args.to || DUR), DUR)
  const total = Math.round((to - from) * fps)
  const outDir = path.join(OUTD, 'parts' + TAG); fs.mkdirSync(outDir, { recursive: true })
  const metaFile = path.join(outDir, 'meta.json')
  const resume = args.resume && fs.existsSync(metaFile)
  const meta = resume ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : { per: Math.ceil(total / workers), workers, fps, from, segs: {} }
  if (!resume) { for (const f of fs.readdirSync(outDir)) fs.rmSync(path.join(outDir, f)); fs.writeFileSync(metaFile, JSON.stringify(meta)) }
  const { per } = meta
  const countFrames = f => fs.existsSync(f) ? +execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f]).toString().trim().replace(',', '') : 0
  const t0 = Date.now(); let done = 0
  // 每个工作段由若干子文件组成：partW.mp4、partW_1.mp4……按顺序拼接
  const segFiles = w => fs.readdirSync(outDir).filter(f => new RegExp(`^part${w}(_\\d+)?\\.mp4$`).test(f)).sort((a, b) => (+(a.match(/_(\d+)/)?.[1] ?? 0)) - (+(b.match(/_(\d+)/)?.[1] ?? 0)))
  await Promise.all(Array.from({ length: meta.workers }, async (_, w) => {
    const a0 = w * per, b = Math.min(total, a0 + per); if (a0 >= b) return
    const have = segFiles(w).reduce((n, f) => n + countFrames(path.join(outDir, f)), 0)
    let a = a0 + have
    let sub = segFiles(w).length
    while (a < b) {
      const out = path.join(outDir, sub ? `part${w}_${sub}.mp4` : `part${w}.mp4`); sub++
      const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(fps), out], { stdio: ['pipe', 'inherit', 'inherit'] })
      let page
      try {
        page = await openPage()
        for (; a < b; a++) {
          await page.evaluate(t => window.seek(t), from + a / fps)
          const buf = await page.screenshot({ type: 'jpeg', quality: 95, timeout: 60000 })
          if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r))
          if (++done % 300 === 0) { const sp = done / ((Date.now() - t0) / 1000); console.log(`进度 ${done} 帧，${sp.toFixed(1)} 帧/秒`) }
        }
      } catch (e) {
        console.log(`[段 ${w}] 第 ${a} 帧出错，重开页面继续：`, e.message.split('\n')[0])
      }
      ff.stdin.end(); await new Promise(r => ff.on('close', r)); await page?.close().catch(() => {})
    }
  }))
  const list = Array.from({ length: meta.workers }, (_, w) => segFiles(w).map(f => `file '${f}'`)).flat().join('\n')
  fs.writeFileSync(path.join(outDir, 'list.txt'), list)
  await new Promise(r => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(outDir, 'list.txt'), '-c', 'copy', path.join(OUTD, `video_silent${TAG}.mp4`)], { stdio: 'inherit' }).on('close', r))
  const got = countFrames(path.join(OUTD, `video_silent${TAG}.mp4`))
  console.log('画面完成', path.join(OUTD, `video_silent${TAG}.mp4`), '帧数', got, '/', total, '用时', ((Date.now() - t0) / 60000).toFixed(1), '分钟')
}
await browser.close(); server.close()
