// 录城里实拍：本地预览 feat/arc-night-city 的构建（读 Arc 主网实时数据），CDP 截帧 → 60fps 全帧内 MP4
// 用法（先在仓库根目录 npm run build）：
//   EP=ep01-arc-basics node tools/record-city.mjs <名字> "<查询串>" [秒数=14] [预热秒=10]
//   例：node tools/record-city.mjs council "?place=council&lang=en"
// 画面全部来自实时链上数据，不注入任何构造的数据
import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const ROOT = path.resolve(new URL('..', import.meta.url).pathname)
const REPO = path.resolve(ROOT, '../..')
const EP = process.env.EP || 'ep01-arc-basics'
const [name, query, secs = '14', warm = '10'] = process.argv.slice(2)
const outDir = path.join(ROOT, 'assets', EP), tmp = path.join(outDir, '.frames-' + name)
fs.mkdirSync(outDir, { recursive: true }); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true })

const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '8945', '--strictPort'], { cwd: REPO, stdio: 'pipe' })
// 等预览服务器真正可访问（机器忙时 vite 启动会超过 5 秒），最多 60 秒
for (let i = 0; i < 120; i++) {
  if (await fetch('http://127.0.0.1:8945/').then(r => r.ok, () => false)) break
  await new Promise(r => setTimeout(r, 500))
}
const browser = await chromium.launch({ headless: true, args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })
  page.on('pageerror', e => console.log('[页面错误]', e.message))
  await page.goto(`http://127.0.0.1:8945/${query}`, { waitUntil: 'load' })
  await page.waitForTimeout(+warm * 1000)
  // 可选：开录前的点击步骤，ACTIONS='[{"click":"#rows .row"},{"text":"Whole transaction"},{"wait":2000}]'
  for (const a of JSON.parse(process.env.ACTIONS || '[]')) {
    try {
      if (a.click) await page.locator(a.click).first().click({ timeout: 8000 })
      if (a.text) await page.getByText(a.text, { exact: false }).first().click({ timeout: 8000 })
      if (a.key) await page.keyboard.press(a.key)
    } catch (e) { console.log('步骤失败', JSON.stringify(a), e.message.split('\n')[0]) }
    await page.waitForTimeout(a.wait ?? 1200)
  }
  const cdp = await page.context().newCDPSession(page)
  const frames = []
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const f = path.join(tmp, String(frames.length).padStart(5, '0') + '.jpg')
    fs.writeFileSync(f, Buffer.from(data, 'base64')); frames.push({ f, ts: metadata.timestamp })
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 })
  await page.waitForTimeout(+secs * 1000)
  await cdp.send('Page.stopScreencast')
  // 按真实时间戳写 concat 清单，再转恒定 60fps、全帧内编码（逐帧定位才准）
  let list = ''
  frames.forEach((fr, i) => { const d = i + 1 < frames.length ? frames[i + 1].ts - fr.ts : 1 / 30; list += `file '${fr.f}'\nduration ${d.toFixed(4)}\n` })
  list += `file '${frames.at(-1).f}'\n`
  fs.writeFileSync(path.join(tmp, 'list.txt'), list)
  const out = path.join(outDir, name + '.mp4')
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), '-vf', 'fps=60,scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-g', '1', '-crf', '16', '-preset', 'medium', out])
  console.log('录好', out, '帧数', frames.length, '平均帧率', (frames.length / (frames.at(-1).ts - frames[0].ts)).toFixed(1))
} finally {
  await browser.close(); server.kill()
}
