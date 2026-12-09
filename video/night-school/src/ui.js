// 黑板版界面零件：卡片、胶囊、数据框、章节标题、线性图标
import { h, place } from './core.js'

/** 全系列固定的实体颜色（第 1 集定下后不变） */
export const C = { usdc: '#4f95f5', volatile: '#f2994a', validator: '#8f63d2', pink: '#ff4fa3', cyan: '#3ef2e0', yellow: '#ffd23f', ok: '#3fbf7f', chalk: '#f2efe6', ink: '#1d1a26', grey: '#8b8597', arcCyan: '#3ad6ff' }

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
