// 动画核心：全片是时间 t（秒）的纯函数，便于逐帧确定性渲染。两种演法：按镜头硬切（shots/*.js），或一镜到底（stage.js，段落只用来排时间）
export const W = 1920, H = 1080
export const Q = new URLSearchParams(location.search)
export const LANG = Q.get('lang') === 'en' ? 'en' : 'zh'
/** 按语言取文本 */
export const L = (zh, en) => (LANG === 'en' ? en : zh)
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, k) => a + (b - a) * k
export const easeOut = x => 1 - Math.pow(1 - clamp(x), 3)
export const easeIn = x => Math.pow(clamp(x), 3)
export const easeInOut = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2 }
export const linear = x => clamp(x)
export const back = x => { x = clamp(x); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2) }
export const prog = (t, at, dur = .4) => clamp((t - at) / dur)
/** 0→1→0 的小跳 */
export const bump = (t, at, dur = .45) => { const p = prog(t, at, dur); return p > 0 && p < 1 ? Math.sin(p * Math.PI) : 0 }
/** 衰减抖动 */
export const shake = (t, at, amp = 8, dur = .6, f = 38) => t < at ? 0 : Math.sin((t - at) * f) * amp * Math.max(0, 1 - (t - at) / dur)

export let TL = null
export function setTimeline(tl) { TL = tl }

/** 创建元素：h('div.card.big', {style}, children) */
export function h(sel, attrs = {}, ...kids) {
  const [tag, ...cls] = sel.split('.')
  const el = document.createElement(tag || 'div')
  if (cls.length) el.className = cls.join(' ')
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'style' && typeof v === 'object') Object.assign(el.style, v)
    else if (k === 'html') el.innerHTML = v
    else el.setAttribute(k, v)
  }
  for (const c of kids.flat()) if (c != null) el.append(c.nodeType ? c : document.createTextNode(c))
  return el
}
/** HTML 片段转节点 */
export function frag(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild }

/**
 * 关键帧插值：keys = [[t, {x, y, s, r, o, ...}], ...]（t 为镜头内秒数，升序）。
 * 每个关键帧只写变化的属性，其余沿用上一帧；可在属性里写 e: 缓动函数（作用于进入该帧的那一段）
 */
export function K(keys, t) {
  const st = {}
  let prev = null
  for (const [kt, v] of keys) {
    const full = { ...(prev ? prev.v : {}), ...v }
    if (t < kt && prev) {
      const k = (v.e || easeInOut)((t - prev.t) / (kt - prev.t))
      for (const p of Object.keys(full)) if (p !== 'e') st[p] = typeof full[p] === 'number' && typeof prev.v[p] === 'number' ? lerp(prev.v[p], full[p], k) : (k < 1 ? prev.v[p] ?? full[p] : full[p])
      return st
    }
    if (t < kt && !prev) return strip(full)
    prev = { t: kt, v: full }
  }
  return strip(prev ? prev.v : {})
}
const strip = o => { const r = { ...o }; delete r.e; return r }

/** 摆放：anchor 'bc' 以脚底中心为锚点（角色），'c' 以中心为锚点（道具） */
export function pose(el, { x = 0, y = 0, s = 1, sx = 1, sy = 1, r = 0, o = 1, dx = 0, dy = 0 } = {}, anchor = 'bc') {
  const a = anchor === 'bc' ? 'translate(-50%,-100%)' : anchor === 'tl' ? '' : anchor === 'tr' ? 'translate(-100%,0)' : 'translate(-50%,-50%)'
  el.style.left = x + 'px'; el.style.top = y + 'px'
  el.style.transformOrigin = anchor === 'bc' ? '50% 100%' : anchor === 'tl' ? '0 0' : anchor === 'tr' ? '100% 0' : '50% 50%'
  el.style.transform = `translate(${dx}px,${dy}px) ${a} rotate(${r}deg) scale(${s * sx},${s * sy})`
  el.style.opacity = clamp(o).toFixed(3)
  el.style.visibility = o <= .002 ? 'hidden' : 'visible'
}
/** 显隐：从 at 起淡入（pop 弹出），到 out 淡出 */
export function show(el, t, at, out = Infinity, { anim = 'pop', dur = .3, base = {} , anchor = 'c' } = {}) {
  const pin = prog(t, at, dur), pout = 1 - prog(t, out, .25)
  const o = Math.min(pin, pout)
  const s = anim === 'pop' ? lerp(.5, 1, back(pin)) : 1
  const dy = anim === 'up' ? (1 - easeOut(pin)) * 30 : 0
  pose(el, { ...base, s: (base.s ?? 1) * s, o: o * (base.o ?? 1), dy: (base.dy ?? 0) + dy }, anchor)
}

/** 镜头上下文：t0/t1 为全局起止；cue(i) 第 i 句开始；end(i) 第 i 句结束；at(rel) 镜头内相对秒 */
export class Shot {
  constructor(id, root) {
    this.id = id
    this.meta = TL.shots.find(s => s.id === id)
    this.lines = this.meta.lines.map(i => TL.lines[i])
    this.root = root
    this.t0 = this.meta.start; this.t1 = this.meta.end; this.dur = this.t1 - this.t0
  }
  /** 第 i 句开始（镜头内相对秒） */
  cue(i, off = 0) { return this.lines[i].start - this.t0 + off }
  end(i, off = 0) { return this.lines[i].end - this.t0 + off }
  /** 第 i 句开始 / 结束 / 中间某比例处的全局秒（一镜到底时用） */
  gc(i, off = 0) { return this.lines[i].start + off }
  ge(i, off = 0) { return this.lines[i].end + off }
  gm(i, k = .5) { return this.lines[i].start + (this.lines[i].end - this.lines[i].start) * k }
  /** 镜头结束前 off 秒（相对秒） */
  tail(off = 0) { return this.dur - off }
  add(el) { this.root.append(el); return el }
}
/** 某角色此刻是否在说话（非气泡行） */
export function talking(who, t) { return TL.lines.some(l => l.who === who && !l.bubble && t >= l.start && t <= l.end - .04) }
