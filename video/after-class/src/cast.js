// 可动角色：把定稿 SVG 包成可摆放的演员，加上眨眼、说话口型/弹跳、屏幕脸覆盖层
import { coinSVG, botSVG, btcSVG, vendSVG, zapSVG, memeSVG, euroSVG, phishSVG, phishCourierSVG, coinBackSVG, memeBackSVG } from './svg.js'
import { pose, talking, L } from './core.js'

// 覆盖区域（占 SVG 盒子的百分比：左、上、宽、高）
export const AREA = {
  botFace: [23.8, 36.5, 52.3, 30.6],   // 小 402 屏幕脸
  botBadge: [36.2, 78.8, 27.7, 8.8],   // 小 402 胸牌号码
  vendFace: [26, 17.1, 48, 20.6],      // 贩卖机屏幕脸
  vendGlass: [26, 41.2, 35.3, 37.6],   // 贩卖机玻璃柜
  vendSlot: [26, 81.8, 35.3, 7.6],     // 贩卖机取物口
}

const VARIANTS = {
  U: size => {
    const v = {}
    for (const m of ['idle', 'explain']) for (const mo of ['open', 'closed']) v[m + '-' + mo] = coinSVG(size, m, mo)
    v.happy = coinSVG(size, 'happy'); v.surprised = coinSVG(size, 'surprised'); v.back = coinBackSVG(size)
    return v
  },
  bot402: size => Object.fromEntries(['idle', 'confused', 'crash', 'happy'].map(m => [m, botSVG(size, m)])),
  vendo: size => ({ idle: vendSVG(size) }),
  uncleb: size => ({ idle: btcSVG(size) }),
  unclebBare: size => ({ idle: btcSVG(size, { hat: false }) }),   // 第 3 集：帽子由舞台单独叠加
  zap: size => ({ idle: zapSVG(size) }),
  moonie: size => ({ idle: memeSVG(size) }),
  // 第 4 集：便利贴由舞台另贴（bare），转身亮背上的抄本（back）
  moonieBare: size => ({ idle: memeSVG(size, { note: false }), back: memeBackSVG(size) }),
  euri: size => ({ idle: euroSVG(size) }),
  phish: size => ({ idle: phishSVG(size) }),
  // 第 2 集：外卖小哥扮相；bare 为假胡子掉了
  courier: size => { const box = L('免费披萨', 'FREE PIZZA'); return { idle: phishCourierSVG(size, { box }), bare: phishCourierSVG(size, { beard: false, box }) } },
}

export class Actor {
  /** who：角色键（与台词 who 一致）；size：SVG 宽度像素 */
  constructor(who, size, { flip = false, z = 3, voice } = {}) {
    this.voice = voice ?? who  // 配音角色键（同一角色换装时外形键不同，台词 who 不变）
    this.who = who; this.size = size; this.flip = flip
    this.el = document.createElement('div'); this.el.className = 'actor'; this.el.style.zIndex = z
    this.inner = document.createElement('div'); this.inner.className = 'actor-in'
    this.inner.style.fontSize = (size / 10) + 'px'
    this.el.append(this.inner)
    this.v = {}
    for (const [k, html] of Object.entries(VARIANTS[who](size))) {
      const d = document.createElement('div'); d.innerHTML = html; d.style.display = 'none'; d.className = 'var'
      this.inner.append(d); this.v[k] = d
    }
    this.layers = {}
    this.mood = Object.keys(this.v)[0].split('-')[0]
    this.blinkOff = Math.random() * 3
  }
  /** 在某个区域上盖一层内容（如屏幕脸）；html 为空则移除 */
  overlay(name, area, html, style = '') {
    let d = this.layers[name]
    if (!html) { if (d) d.style.display = 'none'; return this }
    if (!d) { d = document.createElement('div'); d.className = 'ov'; this.inner.append(d); this.layers[name] = d }
    const [l, t, w, hh] = AREA[area] || area
    d.style.cssText = `left:${l}%;top:${t}%;width:${w}%;height:${hh}%;${style}`
    if (d._html !== html) { d.innerHTML = html; d._html = html }
    d.style.display = 'flex'
    return this
  }
  /** t 为全局秒；st 为 pose 参数；mood 可覆盖 */
  update(t, st, mood = null) {
    if (mood) this.mood = mood
    const speak = talking(this.voice, t)
    let key = this.mood
    if (this.who === 'U' && (this.mood === 'idle' || this.mood === 'explain')) {
      const open = speak && ((t * 7.3 + Math.sin(t * 3.1)) % 1) < .55
      key = this.mood + '-' + (open ? 'open' : 'closed')
    }
    if (!this.v[key]) key = Object.keys(this.v)[0]
    for (const [k, d] of Object.entries(this.v)) d.style.display = k === key ? 'block' : 'none'
    const eyes = this.v[key].querySelector('.eyes')
    if (eyes) { const bp = ((t + this.blinkOff) % 3.4) / 3.4; eyes.style.transform = `scaleY(${bp > .955 ? .1 : 1})` }
    const smoke = this.v[key].querySelector('.smoke')
    if (smoke) { const k = (t * 1.6) % 1; smoke.setAttribute('transform', `translate(${k * 10} ${-k * 26})`); smoke.style.opacity = (1 - k * .6).toFixed(2) }
    // 说话：U 老师换嘴型，其他角色身体轻轻一伸一缩
    const talkSq = speak && this.who !== 'U' ? Math.sin(t * 26) * .035 : 0
    const breath = Math.sin(t * 2.4 + this.blinkOff) * .012
    const p = { ...st }
    p.sy = (p.sy ?? 1) * (1 + breath + talkSq)
    p.sx = (p.sx ?? 1) * (this.flip ? -1 : 1) * (1 - breath * .5)
    pose(this.el, p, 'bc')
    this.last = p   // 画面风格模块据此画接触阴影
  }
}
