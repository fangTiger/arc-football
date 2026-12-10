// 由时间轴导出 WebVTT 字幕 out/<EP>/<lang>/<EP>-<lang>.vtt（含小 402 的气泡台词）
import fs from 'node:fs'
const ROOT = new URL('..', import.meta.url).pathname
const EP = process.env.EP || 'ep01-here', LANG = process.env.VLANG || 'zh'
const tl = JSON.parse(fs.readFileSync(`${ROOT}out/${EP}/${LANG}/timeline.json`, 'utf8'))
const ts = s => { const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}` }
const cues = tl.subs.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join('\n')
fs.writeFileSync(`${ROOT}out/${EP}/${LANG}/${EP}-${LANG}.vtt`, 'WEBVTT\n\n' + cues)
console.log('字幕完成', LANG, tl.subs.length, '条')
