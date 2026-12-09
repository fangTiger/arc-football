// 用项目里的 Playwright 把两张设定稿截成 PNG（在本目录运行：node render.mjs）
import { chromium } from '../../../../node_modules/playwright/index.mjs'
const dir = new URL('.', import.meta.url).pathname
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } })
for (const n of ['characters', 'frame']) {
  await p.goto('file://' + dir + n + '.html'); await p.waitForTimeout(400)
  await p.screenshot({ path: dir + n + '.png' })
}
await b.close(); console.log('done')
