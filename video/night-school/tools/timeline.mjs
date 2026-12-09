// 由 <EP>/script.json + 配音清单生成全片时间轴 out/<EP>/timeline.json（画面、音轨、字幕共用）
// 小 402 的气泡行（bot）不配音，按固定时长占位；画面上不出底部字幕（气泡已显示），但写进 VTT
import fs from 'node:fs'
const ROOT = new URL('..', import.meta.url).pathname
const EP = process.env.EP || 'ep01-arc-basics'
const OUT = `${ROOT}out/${EP}/`
const script = JSON.parse(fs.readFileSync(`${ROOT}${EP}/script.json`, 'utf8'))
const man = JSON.parse(fs.readFileSync(OUT + 'audio/manifest.json', 'utf8'))
const LEAD = 0.4, GAP = 0.34, BOT_GAP = 0.2, SCENE_GAP = 0.9, TAIL = 3.5
const MAX_EN = 46

/** 英文字幕切分：先按句号/问号，再按逗号，仍超长就在靠中间的空格处断开 */
function chunksEn(text) {
  const out = []
  // 只在句末标点后接空格或结尾时断句，避免把 1.9% 这类小数拆开
  const sentences = text.split(/(?<=[.?!])\s+/).map(s => s.trim()).filter(Boolean)
  for (const s of sentences) {
    if (s.length <= MAX_EN) { out.push(s); continue }
    const parts = s.split(/(?<=,)\s/)
    let cur = ''
    for (const p of parts) {
      if (!cur) cur = p
      else if ((cur + ' ' + p).length <= MAX_EN) cur += ' ' + p
      else { out.push(cur); cur = p }
    }
    if (cur) out.push(cur)
  }
  // 仍超长：按词对半断
  return out.flatMap(c => {
    if (c.length <= MAX_EN) return [c]
    const w = c.split(' '), half = c.length / 2
    let acc = 0, k = 0
    while (k < w.length && acc + w[k].length < half) acc += w[k++].length + 1
    return [w.slice(0, k).join(' '), w.slice(k).join(' ')]
  })
}
/** 按字数比例给分段分配时间 */
function spread(parts, start, dur, weight = s => s.length) {
  const total = parts.reduce((a, c) => a + weight(c), 0)
  let t = start
  return parts.map(c => { const d = dur * weight(c) / total; const r = { text: c, start: +t.toFixed(3), end: +(t + d).toFixed(3) }; t += d; return r })
}

let t = LEAD, idx = 0
const scenes = [], lines = [], subs = [], zh = [], sfx = []
for (const [si, s] of script.scenes.entries()) {
  if (si > 0) t += SCENE_GAP
  const sc = { id: s.id, start: +Math.max(0, t - 0.6).toFixed(3), lines: [] }
  for (const l of s.lines) {
    const key = String(idx).padStart(2, '0')
    const m = man[key]
    if (!m) throw new Error('缺少配音 ' + key)
    const dur = l.bot ? (l.dur || 2.2) : m.dur
    const line = { i: idx, scene: s.id, text: l.text, start: +t.toFixed(3), end: +(t + dur).toFixed(3) }
    if (l.bot) { line.bot = l.bot; sfx.push({ kind: 'beep', at: line.start }) }
    else line.wav = `out/${EP}/audio/${key}.wav`
    if (l.sfx) sfx.push({ kind: l.sfx, at: +(line.start - 0.15).toFixed(3) })
    lines.push(line); sc.lines.push(idx)
    if (l.bot) subs.push({ text: '[402] ' + l.text, start: line.start, end: line.end, bot: true })
    else subs.push(...spread(chunksEn(l.text), line.start, dur))
    const zhParts = l.zh.split('|').map(x => x.trim()).filter(Boolean)
    zh.push(...spread(l.bot ? ['[402] ' + zhParts.join('')] : zhParts, line.start, dur))
    t += dur + (l.bot ? BOT_GAP : GAP); idx++
  }
  scenes.push(sc)
}
for (let i = 0; i < scenes.length; i++) scenes[i].end = i + 1 < scenes.length ? scenes[i + 1].start : +(t + TAIL).toFixed(3)
const duration = +(t + TAIL).toFixed(3)
fs.writeFileSync(OUT + 'timeline.json', JSON.stringify({ ep: EP, lesson: script.lesson, label: script.label, duration, scenes, lines, subs, zh, sfx }, null, 1))
console.log('总时长', duration.toFixed(1), 's，场景', scenes.length, '，句', lines.length, '，英文字幕', subs.length, '，中文字幕', zh.length)
