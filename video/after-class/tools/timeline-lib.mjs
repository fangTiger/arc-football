// 《下课以后》时间轴排程（纯函数，有单测）：
// 镜头时长 = max(min, 台词排下来的长度 + TAIL)（镜头可用 tail 覆盖 TAIL，一镜到底的段落之间不留空）；台词默认顺排，at 可钉在镜头内固定秒数；
// bubble 行是小 402 的气泡，不配音，按 dur 占位。同一份剧本按语言各排一次，英文版按英文配音长度自动伸缩。
export const LEAD = 0.35, GAP = 0.3, TAIL = 0.6

const r3 = x => +x.toFixed(3)

/** 音效时间点：数字 = 镜头内秒；'c1+0.2' = 第 1 句开头后 0.2 秒；'e0-0.1' = 第 0 句结尾前 0.1 秒；'c1~0.5' = 第 1 句中间 */
function sfxTime(spec, t0, lines) {
  if (typeof spec === 'number') return t0 + spec
  const m = /^([ce])(\d+)(?:([+-][\d.]+)|~([\d.]+))?$/.exec(spec)
  if (!m) throw new Error('音效时间写法不对：' + spec)
  const l = lines[+m[2]]
  if (!l) throw new Error('音效引用了不存在的台词：' + spec)
  if (m[4] != null) return l.start + (l.end - l.start) * +m[4]
  return (m[1] === 'c' ? l.start : l.end) + (+m[3] || 0)
}

/**
 * @param {{shots: Array<{id:string, min:number, lines:Array<object>}>}} script
 * @param {Record<string, number>} durs 配音时长：键为 “镜头id-句序号”
 * @param {'zh'|'en'} lang
 */
export function buildTimeline(script, durs, lang) {
  let t = 0
  const shots = [], lines = [], subs = [], sfx = []
  for (const s of script.shots) {
    const t0 = t, idx = []
    let prevEnd = null
    s.lines.forEach((l, k) => {
      const key = `${s.id}-${k}`
      let dur
      if (l.bubble) dur = l.dur ?? 2
      else {
        if (!(key in durs)) throw new Error(`缺少配音 ${key}（${l.who}：${l[lang]}）`)
        dur = durs[key]
      }
      let start
      if (l.at != null) start = Math.max(t0 + l.at, prevEnd ?? t0)
      else start = prevEnd == null ? t0 + LEAD : prevEnd + (l.gap ?? GAP)
      const line = { i: lines.length, key, shot: s.id, who: l.who, text: l[lang], start: r3(start), end: r3(start + dur) }
      if (l.bubble) line.bubble = true
      else line.wav = `${key}.wav`
      if (l.vo) line.vo = true
      lines.push(line); idx.push(line.i)
      subs.push({ text: l[lang], start: line.start, end: line.end, who: l.who, ...(l.bubble ? { bubble: true } : {}) })
      prevEnd = line.end
    })
    const end = r3(Math.max(t0 + s.min, prevEnd == null ? 0 : prevEnd + (s.tail ?? TAIL)))
    const mine = idx.map(i => lines[i])
    for (const [kind, spec, dur] of s.sfx || []) sfx.push({ kind, at: r3(sfxTime(spec, t0, mine)), ...(dur != null ? { dur } : {}), shot: s.id })
    shots.push({ id: s.id, start: r3(t0), end, lines: idx })
    t = end
  }
  sfx.sort((a, b) => a.at - b.at)
  return { lang, duration: r3(t), shots, lines, subs, sfx }
}
