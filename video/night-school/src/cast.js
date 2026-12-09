// 角色：U 老师（蓝色美元币 + 头顶霓虹弧）与小 402（AI 代理人工牌）
// 形象逐笔移植自 docs/plans/assets/arc-night-school/chars.js（定稿），这里只加了眨眼、说话口型、走路弹跳、气泡等动作层
import { clamp, easeInOut, lerp, TL } from './core.js'

let _uid = 0
const INK = '#2b2340'

/** U 老师 SVG。mood: idle | explain | happy | surprised；mouth: open | closed（覆盖默认嘴型） */
export function coinSVG(size = 300, mood = 'idle', mouth = null) {
  const u = 'c' + (++_uid)
  let s = `<defs>
    <radialGradient id="${u}g" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#8cc2ff"/><stop offset=".5" stop-color="#3f8cf0"/><stop offset="1" stop-color="#2160c4"/></radialGradient>
    <linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3ad6ff"/><stop offset=".5" stop-color="#ffffff"/><stop offset="1" stop-color="#ff4fa3"/></linearGradient>
    <filter id="${u}f" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7"/></filter></defs>`
  const star = (x, y, r, o = 1) => `<path d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z" fill="#fff" opacity="${o}"/>`
  const arc = `M22 66 A170 170 0 0 1 278 66`
  s += `<path d="${arc}" stroke="url(#${u}a)" stroke-width="16" fill="none" stroke-linecap="round" filter="url(#${u}f)" opacity=".8"/>`
  s += `<path d="${arc}" stroke="url(#${u}a)" stroke-width="9" fill="none" stroke-linecap="round"/>`
  s += star(22, 44, 9, .9) + star(286, 40, 7, .8) + star(292, 110, 5, .6)
  s += `<ellipse cx="122" cy="306" rx="18" ry="10" fill="#1b4fa8"/><ellipse cx="178" cy="306" rx="18" ry="10" fill="#1b4fa8"/>`
  s += `<ellipse cx="34" cy="206" rx="15" ry="20" fill="#2a6ad6" transform="rotate(20 34 206)"/>`
  if (mood === 'explain') {
    s += `<line x1="262" y1="214" x2="300" y2="140" stroke="#c9935f" stroke-width="7" stroke-linecap="round"/><circle cx="301" cy="138" r="6" fill="#fff"/>`
    s += `<ellipse cx="264" cy="214" rx="15" ry="15" fill="#2a6ad6"/>`
  } else s += `<ellipse cx="266" cy="206" rx="15" ry="20" fill="#2a6ad6" transform="rotate(-20 266 206)"/>`
  s += `<circle cx="150" cy="190" r="118" fill="#2a64c8"/>`
  s += `<circle cx="150" cy="190" r="111" fill="none" stroke="#9cc8ff" stroke-width="7" stroke-dasharray="3 6" opacity=".55"/>`
  s += `<circle cx="150" cy="190" r="100" fill="url(#${u}g)"/>`
  s += `<ellipse cx="108" cy="130" rx="34" ry="18" fill="#fff" opacity=".22" transform="rotate(-30 108 130)"/>`
  s += `<text x="150" y="144" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="40" fill="#fff" opacity=".95">$</text>`
  s += `<ellipse cx="98" cy="222" rx="14" ry="8" fill="#ff8fb1" opacity=".75"/><ellipse cx="202" cy="222" rx="14" ry="8" fill="#ff8fb1" opacity=".75"/>`
  const eye = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="12" ry="16" fill="${INK}"/><circle cx="${x - 4}" cy="${y - 6}" r="5" fill="#fff"/><circle cx="${x + 4}" cy="${y + 6}" r="2.4" fill="#fff"/>`
  if (mood === 'happy') s += `<path d="M110 196 Q122 181 134 196" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M166 196 Q178 181 190 196" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/>`
  else if (mood === 'surprised') s += `<circle cx="122" cy="192" r="13" fill="${INK}"/><circle cx="118" cy="187" r="4.5" fill="#fff"/><circle cx="178" cy="192" r="13" fill="${INK}"/><circle cx="174" cy="187" r="4.5" fill="#fff"/>`
  else s += `<g class="eyes">${eye(122, 192) + eye(178, 192)}</g>`
  s += `<circle cx="122" cy="192" r="22" fill="none" stroke="#ffe08a" stroke-width="3.5"/><circle cx="178" cy="192" r="22" fill="none" stroke="#ffe08a" stroke-width="3.5"/><path d="M144 190 Q150 185 156 190" stroke="#ffe08a" stroke-width="3.5" fill="none"/>`
  const open = mouth ? mouth === 'open' : (mood === 'explain' || mood === 'happy')
  if (mood === 'surprised') s += `<ellipse cx="150" cy="230" rx="7" ry="9" fill="#7a2b44"/>`
  else if (open) s += `<path d="M138 222 Q150 244 162 222 Z" fill="#7a2b44"/><path d="M143 230 Q150 237 157 230" fill="#ff8fa3"/>`
  else s += `<path d="M139 223 Q150 234 161 223" stroke="${INK}" stroke-width="4.5" fill="none" stroke-linecap="round"/>`
  return `<svg width="${size}" height="${size * 340 / 310}" viewBox="0 -20 310 340" style="overflow:visible">${s}</svg>`
}

/** 小 402 SVG。mood: idle | confused | crash | happy */
export function botSVG(size = 220, mood = 'idle') {
  const u = 'k' + (++_uid)
  const C = '#5ef0e0', dead = mood === 'crash'
  let s = `<defs><linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dfe6f3"/></linearGradient>
    <linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dead ? '#9aa1ad' : '#3ad6ff'}"/><stop offset=".5" stop-color="${dead ? '#c4cad4' : '#b9f3ff'}"/><stop offset="1" stop-color="${dead ? '#9aa1ad' : '#ff4fa3'}"/></linearGradient>
    <filter id="${u}e"><feGaussianBlur stdDeviation="3"/></filter></defs>`
  const coin = (x, y) => `<circle cx="${x}" cy="${y}" r="17" fill="#2a64c8"/><circle cx="${x}" cy="${y}" r="13" fill="#4f95f5"/><text x="${x}" y="${y + 6}" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="17" fill="#fff">$</text>`
  let b = ''
  b += `<path d="M95 10 Q130 -14 165 10" stroke="#ff5d8a" stroke-width="9" fill="none" stroke-linecap="round"/>`
  b += `<rect x="112" y="12" width="36" height="34" rx="8" fill="#c4cfe2"/><rect x="121" y="20" width="18" height="10" rx="5" fill="#8d99ae"/>`
  b += `<ellipse cx="108" cy="308" rx="18" ry="10" fill="#c4cfe2"/><ellipse cx="152" cy="308" rx="18" ry="10" fill="#c4cfe2"/>`
  if (mood === 'happy') {
    b += `<ellipse cx="26" cy="128" rx="14" ry="20" fill="url(#${u}w)" transform="rotate(-30 26 128)"/><ellipse cx="234" cy="128" rx="14" ry="20" fill="url(#${u}w)" transform="rotate(30 234 128)"/>` + coin(242, 104)
  } else {
    b += `<ellipse cx="36" cy="208" rx="14" ry="20" fill="url(#${u}w)" transform="rotate(20 36 208)"/><ellipse cx="224" cy="214" rx="14" ry="14" fill="url(#${u}w)"/>` + coin(236, 232)
  }
  b += `<rect x="42" y="42" width="176" height="256" rx="34" fill="url(#${u}w)"/>`
  b += `<path d="M42 76 a34 34 0 0 1 34 -34 h108 a34 34 0 0 1 34 34 v14 h-176z" fill="url(#${u}a)"/>`
  b += `<rect x="110" y="56" width="40" height="10" rx="5" fill="#fff" opacity=".9"/>`
  b += `<rect x="62" y="104" width="136" height="104" rx="30" fill="#1d2444"/>`
  b += `<ellipse cx="102" cy="118" rx="26" ry="7" fill="#fff" opacity=".08"/>`
  const eye = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${C}" filter="url(#${u}e)" opacity=".6"/><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${C}"/><circle cx="${x - rx * .35}" cy="${y - ry * .4}" r="${Math.min(rx, ry) * .38}" fill="#fff"/>`
  const blush = `<ellipse cx="80" cy="190" rx="11" ry="6" fill="#ff8fb1" opacity=".8"/><ellipse cx="180" cy="190" rx="11" ry="6" fill="#ff8fb1" opacity=".8"/>`
  const line = (d) => `<path d="${d}" stroke="${C}" stroke-width="4" fill="none" stroke-linecap="round"/>`
  if (mood === 'idle') b += `<g class="eyes">${eye(107, 148, 11, 15) + eye(153, 148, 11, 15)}</g>` + blush + line('M121 172 Q130 180 139 172')
  if (mood === 'confused') b += `<g class="eyes">${eye(106, 146, 14, 18) + eye(155, 152, 7, 8)}</g>` + blush + line('M115 177 q5 -6 10 0 t10 0 t10 0')
  if (mood === 'happy') b += `<path d="M95 152 Q107 136 119 152" stroke="${C}" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M141 152 Q153 136 165 152" stroke="${C}" stroke-width="7" fill="none" stroke-linecap="round"/>` + blush + `<path d="M119 166 Q130 186 141 166 Z" fill="${C}"/>`
  if (dead) {
    const sp = (x, y) => `<path d="M${x} ${y} m0 -2 a2 2 0 1 1 -0.1 0 m0 -5 a8 8 0 1 1 -8 8 m-6 0 a14 14 0 1 1 14 14" stroke="${C}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`
    b += sp(107, 150) + sp(153, 150) + line('M112 182 q4 -5 8 0 t8 0 t8 0 t8 0')
  }
  b += `<text x="130" y="236" text-anchor="middle" font-family="Avenir Next Condensed, sans-serif" font-weight="800" font-size="19" fill="#4a4558" letter-spacing="1">AI AGENT</text>`
  b += `<rect x="94" y="248" width="72" height="30" rx="15" fill="${dead ? '#9aa1ad' : '#ff5d8a'}"/><text x="130" y="269" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="19" fill="#fff">#402</text>`
  b += `<rect x="62" y="250" width="24" height="20" rx="4" fill="#e2ac3f"/><path d="M62 260 h24 M74 250 v20" stroke="#b8862a" stroke-width="2"/>`
  let deco = ''
  if (mood === 'confused') deco += `<g transform="translate(232 30)"><circle r="22" fill="#ffd23f"/><text y="10" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="30" fill="#2b2340">?</text></g>`
  if (dead) deco += `<g class="smoke" fill="#aab1bf"><circle cx="204" cy="34" r="13" opacity=".75"/><circle cx="222" cy="16" r="17" opacity=".6"/><circle cx="246" cy="0" r="19" opacity=".45"/><circle cx="186" cy="22" r="9" opacity=".55"/></g>`
  if (mood === 'happy') deco += `<g fill="#fff3b8"><path d="M18 40 l4 9 l9 4 l-9 4 l-4 9 l-4 -9 l-9 -4 l9 -4z"/><path d="M200 60 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3z"/></g>`
  const tilt = dead ? 'rotate(-7 130 180)' : ''
  return `<svg width="${size}" height="${size * 340 / 260}" viewBox="0 -20 260 340" style="overflow:visible">${s}<g transform="${tilt}">${b}</g>${deco}</svg>`
}

/**
 * 可动角色：关键帧驱动。key(t, x, y, {mood, hop, dur, hide, s})
 * x 为脚底中心，y 为脚底；hop 原地小跳；hide 淡出；dur 走位时长
 */
class Actor {
  constructor(layer, kind, size, variants) {
    this.kind = kind; this.size = size
    this.el = document.createElement('div'); this.el.className = 'actor ' + kind
    this.el.innerHTML = '<div class="shadow"></div>'
    this.v = {}
    for (const [k, html] of Object.entries(variants)) {
      const d = document.createElement('div'); d.innerHTML = html; d.style.display = 'none'
      this.el.append(d); this.v[k] = d
    }
    layer.append(this.el)
    this.w = size; this.h = this.v[Object.keys(this.v)[0]].firstChild.getAttribute('height') * 1
    this.keys = []
  }
  key(t, x, y, o = {}) { this.keys.push({ t, x, y, s: 1, ...o }); this.keys.sort((a, b) => a.t - b.t); return this }
  /** 取 t 时刻的位置与状态 */
  state(t) {
    const ks = this.keys
    let i = 0
    while (i + 1 < ks.length && ks[i + 1].t <= t) i++
    const k = ks[i], p = i > 0 ? ks[i - 1] : k
    const m = k.t <= t ? clamp((t - k.t) / Math.max(k.dur ?? .7, 1e-3)) : 1
    const e = easeInOut(m)
    const x = lerp(p.x, k.x, e), y = lerp(p.y, k.y, e), s = lerp(p.s, k.s, e)
    const dist = Math.hypot(k.x - p.x, k.y - p.y)
    let hopY = 0, tilt = 0, squash = 1
    if (m > 0 && m < 1 && dist > 4) {   // 走路：一蹦一蹦
      const hops = Math.max(1, Math.round(dist / 140))
      hopY = -Math.abs(Math.sin(m * Math.PI * hops)) * 30
      tilt = Math.sign(k.x - p.x) * 5
    }
    if (k.hop && t >= k.t) {             // 原地小跳：先压扁再弹起
      const hp = clamp((t - k.t) / .5)
      hopY += -Math.sin(hp * Math.PI) * 40; squash = 1 + Math.sin(hp * Math.PI) * .07
    }
    if (k.shake && t >= k.t) tilt += Math.sin((t - k.t) * 40) * 4 * Math.max(0, 1 - (t - k.t) / .8)
    let alpha = 1
    if (k.hide) alpha = 1 - clamp((t - k.t) / .35)
    else if (p.hide && i > 0) alpha = clamp((t - k.t) / .35)
    // 心情：取最近一个写了 mood 的关键帧
    let mood = null
    for (let j = i; j >= 0 && !mood; j--) if (ks[j].mood && ks[j].t <= t) mood = ks[j].mood
    return { x, y, s, hopY, tilt, squash, alpha, mood }
  }
  place(st, t) {
    const breath = 1 + Math.sin(t * 2.4 + (this.kind === 'bot' ? 1.3 : 0)) * .015
    this.el.style.opacity = st.alpha.toFixed(3)
    this.el.style.visibility = st.alpha < .01 ? 'hidden' : 'visible'
    this.el.style.left = (st.x - this.w / 2) + 'px'
    this.el.style.top = (st.y - this.h) + 'px'
    this.el.style.transform = `translateY(${st.hopY}px) rotate(${st.tilt}deg) scale(${st.s * breath / st.squash}, ${st.s * st.squash * (2 - breath)})`
  }
  show(name, t) {
    for (const [k, d] of Object.entries(this.v)) d.style.display = k === name ? 'block' : 'none'
    // 眨眼：约每 3.6 秒一次
    const eyes = this.v[name].querySelector('.eyes')
    if (eyes) { const bp = ((t + (this.kind === 'bot' ? 1.7 : 0)) % 3.6) / 3.6; eyes.style.transform = `scaleY(${bp > .96 ? .1 : 1})` }
    const smoke = this.v[name].querySelector('.smoke')
    if (smoke) { const k = (t * 1.6) % 1; smoke.setAttribute('transform', `translate(${k * 10} ${-k * 26})`); smoke.style.opacity = (1 - k * .6).toFixed(2) }
  }
}

/** U 老师：说话时（旁白行）自动张合嘴 */
export class Teacher extends Actor {
  constructor(layer, size = 230) {
    const v = {}
    for (const m of ['idle', 'explain']) for (const mo of ['open', 'closed']) v[m + '-' + mo] = coinSVG(size, m, mo)
    v.happy = coinSVG(size, 'happy'); v.surprised = coinSVG(size, 'surprised')
    super(layer, 'teacher', size, v)
  }
  update(t) {
    if (!this.keys.length) return
    const st = this.state(t); this.place(st, t)
    const mood = st.mood || 'idle'
    if (mood === 'happy' || mood === 'surprised') return this.show(mood, t)
    const talking = TL.lines.some(l => !l.bot && t >= l.start && t <= l.end - .05)
    const open = talking && ((t * 7.3 + Math.sin(t * 3.1)) % 1) < .55
    this.show(mood + '-' + (open ? 'open' : 'closed'), t)
  }
}

/** 小 402：气泡跟随，显示 bot 行的英文 */
export class Bot extends Actor {
  constructor(layer, size = 180) {
    const v = {}
    for (const m of ['idle', 'confused', 'crash', 'happy']) v[m] = botSVG(size, m)
    super(layer, 'bot', size, v)
    this.bubble = document.createElement('div'); this.bubble.className = 'bubble'
    layer.append(this.bubble)
  }
  update(t) {
    if (!this.keys.length) return
    const st = this.state(t); this.place(st, t)
    this.show(st.mood || 'idle', t)
    const line = TL.lines.find(l => l.bot && t >= l.start - .15 && t <= l.end + .25)
    if (!line || st.alpha < .5) { this.bubble.style.opacity = 0; this.bubble.style.visibility = 'hidden'; return }
    this.bubble.textContent = line.text
    this.bubble.style.visibility = 'visible'
    const a = Math.min(clamp((t - line.start + .15) / .25), 1 - clamp((t - line.end - .05) / .2))
    const bw = this.bubble.offsetWidth, bh = this.bubble.offsetHeight
    const headY = st.y - this.h * st.s + st.hopY
    let left = st.x - bw * .7
    left = Math.max(40, Math.min(1880 - bw, left))
    this.bubble.style.setProperty('--tail', Math.max(20, Math.min(bw - 40, st.x - left - 14)) + 'px')
    this.bubble.style.left = left + 'px'; this.bubble.style.top = (headY - bh - 26) + 'px'
    this.bubble.style.opacity = a.toFixed(3)
    this.bubble.style.transform = `scale(${lerp(.7, 1, easeInOut(a))})`
    this.bubble.style.transformOrigin = `${st.x - left}px 100%`
  }
}
