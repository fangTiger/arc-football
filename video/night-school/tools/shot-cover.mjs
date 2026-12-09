// 截取网站用 16:9 封面：cover.html?ep=<EP>（全系列统一模板） → out/<EP>/web/<EP>.jpg（1920×1080）
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
import { chromium } from 'playwright'
const ROOT = path.resolve(new URL('..', import.meta.url).pathname)
const EP = process.env.EP || 'ep01-arc-basics'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end() } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r) })
await new Promise(r => srv.listen(0, '127.0.0.1', r))
const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
p.on('pageerror', e => console.log('页面错误', e.message))
await p.goto(`http://127.0.0.1:${srv.address().port}/cover.html?ep=${EP}`); await p.waitForFunction(() => window.READY)
fs.mkdirSync(path.join(ROOT, 'out', EP, 'web'), { recursive: true })
const out = path.join(ROOT, 'out', EP, 'web', EP + '.jpg')
await p.screenshot({ path: out, type: 'jpeg', quality: 92 })
await b.close(); srv.close(); console.log('封面完成', out)
