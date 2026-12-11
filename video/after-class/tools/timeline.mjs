// 由 <EP>/script.json + 配音清单生成某一语言的时间轴 out/<EP>/<lang>/timeline.json（画面、混音、字幕共用）
// 用法：VLANG=zh EP=ep01-here node tools/timeline.mjs
import fs from 'node:fs'
import { buildTimeline } from './timeline-lib.mjs'
const ROOT = new URL('..', import.meta.url).pathname
const EP = process.env.EP || 'ep01-here', LANG = process.env.VLANG || 'zh'
const OUT = `${ROOT}out/${EP}/${LANG}/`
const script = JSON.parse(fs.readFileSync(`${ROOT}${EP}/script.json`, 'utf8'))
const man = JSON.parse(fs.readFileSync(OUT + 'audio/manifest.json', 'utf8'))
const durs = Object.fromEntries(Object.entries(man).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, v.dur]))
const tl = buildTimeline(script, durs, LANG)
tl.ep = EP; tl.title = script.title[LANG]
if (script.stage) tl.stage = script.stage  // 一镜到底：整集由一个 stage 模块统一演
fs.writeFileSync(OUT + 'timeline.json', JSON.stringify(tl, null, 1))
console.log(LANG, '总时长', tl.duration.toFixed(1), 's，镜头', tl.shots.length, '，句', tl.lines.length)
