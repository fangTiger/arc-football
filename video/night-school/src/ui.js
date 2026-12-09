// 黑板版界面零件：卡片、胶囊、数据框、章节标题、线性图标
import { h, place } from './core.js'

/** 全系列固定的实体颜色（第 1 集定下后不变） */
export const C = { fire: '#ff6b4a', cash: '#3fbf7f', usdc: '#4f95f5', volatile: '#f2994a', validator: '#8f63d2', pink: '#ff4fa3', cyan: '#3ef2e0', yellow: '#ffd23f', ok: '#3fbf7f', chalk: '#f2efe6', ink: '#1d1a26', grey: '#8b8597', arcCyan: '#3ad6ff' }

const P = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cross: '<path d="M6 6l12 12M18 6L6 18"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  loop: '<path d="M20 12a8 8 0 0 1-14.3 4.9M4 12A8 8 0 0 1 18.3 7.1"/><path d="M18.5 3v4.3h-4.3M5.5 21v-4.3h4.3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  bolt: '<path d="M13 2.5L4.5 13.5H12l-1 8 8.5-11H12z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9.5" r="2.8"/><path d="M16.5 14.6A5.5 5.5 0 0 1 21.5 20"/>',
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 14.5V21M9.6 11.2L3.4 9.6M14.4 11.2l6.2-1.6"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  tag: '<path d="M3 12.5V4h8.5L21 13.5 12.5 22z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
  undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12"/>',
  road: '<path d="M8 3L4 21M16 3l4 18M12 4v3M12 10v3M12 16v3"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M14.8 9.2c-.6-1-1.6-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2.1 0 3 5.8 1.5 5.8 4.4 0 1.3-1.3 2.1-3 2.1-1.3 0-2.4-.5-3-1.5M12 6v1.8M12 16.6v1.8"/>',
  eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 6.5L12 13l8.5-6.5"/>',
  bus: '<rect x="4" y="4" width="16" height="13" rx="3"/><path d="M4 11h16M8 20v-3M16 20v-3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
  hash: '<path d="M9 3L7 21M17 3l-2 18M4 8.5h17M3 15.5h17"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".9"/><circle cx="4.5" cy="12" r=".9"/><circle cx="4.5" cy="18" r=".9"/>',
  flame: '<path d="M12 22c4 0 7-2.7 7-6.6 0-3.4-2.3-5.6-3.6-7.4-.4 1.8-1.4 3-2.6 3.6.3-3.3-1.2-6.6-4.3-8.6.2 3.3-1.6 5.6-3 7.6C4.4 12.4 5 14 5 15.4 5 19.3 8 22 12 22z"/>',
  bill: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9v6M18 9v6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  arrowIn: '<path d="M3 12h14M12 6l6 6-6 6"/><path d="M21 4v16"/>',
  arrowOut: '<path d="M3 4v16"/><path d="M7 12h14M16 6l6 6-6 6"/>',
  stamp: '<path d="M9 3h6l-1 7h4l2 5H4l2-5h4z"/><path d="M4 19h16"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
}
export function ic(name, size = 34, color = 'currentColor', sw = 2.2) {
  const s = document.createElement('span')
  s.style.display = 'inline-flex'
  s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`
  return s
}
/** 白色卡片（中心锚点），tab 为彩色小页签 */
export function card(x, y, w, hgt, kids = [], { tab = null, style = {} } = {}) {
  const el = h('div.card', { style: { width: w + 'px', height: hgt + 'px', ...style } }, tab ? h('div.tab', { style: { background: tab } }) : null, ...kids)
  return place(el, x, y)
}
export function pill(x, y, text, cls = '', kids = []) {
  return place(h('div.pill' + (cls ? '.' + cls : ''), {}, ...kids, text), x, y)
}
export function txt(x, y, html, style = {}) {
  return place(h('div', { html, style: { whiteSpace: 'nowrap', ...style } }), x, y)
}
/** 实测数据框：大号青色数字 + 说明 + 来源日期 */
export function dataBox(x, y, w, { n, d, x: extra = null, s }) {
  const nEl = h('div.n', {}, n)
  const el = place(h('div.data', { style: { width: w + 'px', textAlign: 'center' } }, nEl, h('div.d', {}, d), extra ? h('div.x', {}, extra) : null, h('div.s', {}, s)), x, y)
  el.nEl = nEl
  return el
}
/** 章节标题：粉笔大字 + 霓虹粉短下划线（位置与定稿 frame.html 的 LESSON 标题一致） */
export function sectionTitle(s, text, at) {
  const el = h('div', { style: { position: 'absolute', left: '90px', top: '100px' } },
    h('div.chalk', { style: { fontSize: '66px', whiteSpace: 'nowrap' } }, text),
    h('div', { style: { width: '120px', height: '8px', borderRadius: '4px', background: '#ff4fa3', marginTop: '14px' } }))
  s.add(el, at, { anim: 'left' })
  return el
}

/** 片尾署名（全系列统一）：非官方声明 + 作者 + 音乐署名，at 秒淡入 */
export function endCredits(s, at) {
  const el = h('div.endline', { style: { top: '978px' } },
    'Unofficial explainer · Not affiliated with Circle · Arc mainnet data, Dec 2026',
    h('div', { style: { fontSize: '20px', marginTop: '6px', color: 'rgba(255,255,255,.5)' } }, 'Author: Captain@mycndota · Music: “Lobby Time” by Kevin MacLeod (incompetech.com) · CC BY 4.0'))
  s.add(el, at, { anim: 'fade' })
  return el
}

/** 黄色大巴（区块，全系列固定黄色）：宽 w，车身可写字 */
export function busSVG(w = 320, label = '') {
  const s = document.createElement('div')
  s.style.position = 'absolute'
  s.innerHTML = `<svg width="${w}" height="${w * .5}" viewBox="0 0 320 160"><rect x="6" y="14" width="300" height="112" rx="22" fill="${C.yellow}"/><rect x="6" y="96" width="300" height="12" fill="#e8b92c"/>
    ${[0, 1, 2, 3].map(k => `<rect x="${24 + k * 62}" y="30" width="48" height="40" rx="8" fill="#1d2444"/>`).join('')}<rect x="270" y="30" width="26" height="56" rx="6" fill="#1d2444"/>
    <circle cx="74" cy="128" r="20" fill="#2b2340"/><circle cx="74" cy="128" r="8" fill="#c4cfe2"/><circle cx="246" cy="128" r="20" fill="#2b2340"/><circle cx="246" cy="128" r="8" fill="#c4cfe2"/>
    <rect x="300" y="90" width="10" height="12" rx="3" fill="#fff6c9"/>
    <text x="140" y="92" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="20" fill="#2b2340">${label}</text></svg>`
  return s
}

/** 霓虹巨鲸（大额转账）：宽 w */
export function whaleSVG(w = 300, color = C.usdc) {
  const s = document.createElement('div')
  s.style.position = 'absolute'
  s.innerHTML = `<svg width="${w}" height="${w * .6}" viewBox="-10 -40 260 156" style="overflow:visible;filter:drop-shadow(0 0 18px ${color}88)">
    <path d="M58 -6 Q56 -26 46 -34 M62 -6 Q66 -28 80 -34 M60 -6 V-36" stroke="#bfe6ff" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M0 58 Q0 2 92 0 Q172 0 192 48 L232 16 Q240 58 216 70 L238 104 Q200 98 188 82 Q168 116 92 116 Q0 116 0 58Z" fill="${color}"/>
    <path d="M14 78 Q60 108 150 96 Q120 112 80 110 Q30 106 14 78Z" fill="#cfe4ff" opacity=".85"/>
    <circle cx="44" cy="50" r="8" fill="#1d2444"/><circle cx="41" cy="47" r="3" fill="#fff"/>
    <path d="M30 72 Q44 80 58 72" stroke="#1d2444" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`
  return s
}
