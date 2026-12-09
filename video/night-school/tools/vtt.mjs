// 由时间轴导出 WebVTT 字幕：out/<EP>/web/<EP>.en.vtt 与 .zh.vtt（浏览器 <track> 用）
import fs from 'node:fs'
const ROOT = new URL('..', import.meta.url).pathname
const EP = process.env.EP || 'ep01-arc-basics'
const tl = JSON.parse(fs.readFileSync(`${ROOT}out/${EP}/timeline.json`, 'utf8'))
const ts = s => { const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}` }
const vtt = cues => 'WEBVTT\n\n' + cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join('\n')
const dir = `${ROOT}out/${EP}/web/`
fs.mkdirSync(dir, { recursive: true })
fs.writeFileSync(dir + EP + '.en.vtt', vtt(tl.subs))
fs.writeFileSync(dir + EP + '.zh.vtt', vtt(tl.zh))
console.log('字幕完成', tl.subs.length, '条英文，', tl.zh.length, '条中文')
