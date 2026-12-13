// 道具与界面零件：背景、名牌、气泡、角落彩蛋小字、价签、报错弹窗、卷轴、数字小人、门、小票、章、烟、披萨……
// 所有带字的道具都按语言取文本（L），中英两版各自本地化
import { h, frag, L, LANG } from './core.js'

const CN = '"PingFang SC", sans-serif', NUM = '"Avenir Next", "PingFang SC", sans-serif'

/** 背景：alley 不夜城售货机巷（夜景、霓虹、楼群）；keys 不夜城钥匙铺门口；clock 不夜城钟楼下（钟楼本身由第 3 集舞台画，招牌挪到右侧）；launch 不夜城发射台（发射架由第 4 集舞台画）；flash 泛黄回忆；door 夜里的门；board 黑板；west 西部对决；end 片尾 */
export function bg(kind, { plate = false } = {}) {
  // plate：只要招牌（远景由舞台另放图片），不画楼群、渐变底色和路沿
  const el = h(plate ? 'div.bg' : 'div.bg.bg-' + kind)
  if (kind === 'alley' || kind === 'keys' || kind === 'clock' || kind === 'launch' || kind === 'door' || kind === 'west') {
    // 远处楼群剪影 + 亮着的窗
    let b = ''
    const blds = [[0, 380, 170], [150, 300, 140], [270, 420, 210], [470, 340, 150], [600, 260, 120], [1220, 300, 170], [1370, 400, 200], [1560, 330, 150], [1700, 280, 230]]
    for (const [x, hgt, w] of plate ? [] : blds) {
      b += `<rect x="${x}" y="${740 - hgt}" width="${w}" height="${hgt}" fill="${kind === 'west' ? '#5a2a3a' : '#1c2340'}"/>`
      for (let wy = 740 - hgt + 26; wy < 720; wy += 44) for (let wx = x + 18; wx < x + w - 24; wx += 38) {
        const on = ((wx * 7 + wy * 13) % 5) < 2
        b += `<rect x="${wx}" y="${wy}" width="16" height="22" rx="3" fill="${on ? (((wx + wy) % 3) ? '#ffd98a' : '#7fe8ff') : '#27304f'}" opacity="${on ? .75 : 1}"/>`
      }
    }
    const signText = kind === 'keys' ? L('不夜城 · 钥匙铺', 'NIGHT CITY · KEY SHOP') : kind === 'clock' ? L('不夜城 · 钟楼', 'NIGHT CITY · CLOCK TOWER') : kind === 'launch' ? L('不夜城 · 发射台', 'NIGHT CITY · LAUNCHPAD') : L('不夜城 · 售货机巷', 'NIGHT CITY · VENDING ALLEY')
    const sign = kind === 'alley' || kind === 'keys' || kind === 'clock' || kind === 'launch' ? `<g class="neon" transform="translate(${kind === 'clock' ? '1250 440' : '1000 170'})"><rect x="${L(-200, -330)}" y="-46" width="${L(400, 660)}" height="92" rx="18" fill="#140f24" stroke="#ff4fa3" stroke-width="5"/><text y="16" text-anchor="middle" font-family='${CN}' font-weight="800" font-size="${L(44, 40)}" fill="#ffd1ea" style="filter:drop-shadow(0 0 10px #ff4fa3)">${signText}</text></g>` : ''
    el.append(frag(`<svg class="skyline" width="1920" height="1080" viewBox="0 0 1920 1080">${b}${sign}</svg>`))
  }
  if (!plate && (kind === 'alley' || kind === 'keys' || kind === 'clock' || kind === 'launch')) el.append(h('div.curb'))
  return el
}

/** 名牌：黄底小牌子，第二行是一句大白话身份；egg 为灰色角落彩蛋（术语），可省 */
export function nameCard(name, line, egg = '') {
  return h('div.namecard', {}, h('div.nc-n', {}, name), h('div.nc-l', { html: line + (egg ? ` <span class="egg-in">[${egg}]</span>` : '') }))
}
/** 对白气泡（小 402 不出声的台词） */
export function bubble(text, { tail = 'left', fs = 46 } = {}) {
  return h('div.bubble.tail-' + tail, { style: { fontSize: fs + 'px' } }, text)
}
/** 角落彩蛋小字：灰色，字号小 */
export function egg(text) { return h('div.egg', {}, `[${text}]`) }
/** 画面大字（【字】）：彩色贴纸 */
export function sticker(text, { bg = '#ff3b4f', color = '#fff', fs = 58, rot = -3 } = {}) {
  return h('div.sticker', { style: { background: bg, color, fontSize: fs + 'px', transform: `rotate(${rot}deg)` } }, text)
}

/** 屏幕脸：红色 402 / 电量 / 星星眼 / 螺旋眼 / 平眼眨一下 / 门的图案 */
export const face = {
  red402: () => `<div class="scr"><span style="color:#ff3b4f;font:900 92cqh/1 ${NUM};text-shadow:0 0 6cqh #ff3b4f">402</span></div>`,
  battery: (lvl = .12) => `<div class="scr"><div style="width:46%;height:42%;border:5cqh solid #5ef0e0;border-radius:5cqh;position:relative"><div style="position:absolute;left:3cqh;top:3cqh;bottom:3cqh;width:${lvl * 100}%;background:#ff3b4f;border-radius:2cqh"></div><div style="position:absolute;right:-11cqh;top:28%;width:6cqh;height:44%;background:#5ef0e0;border-radius:0 3cqh 3cqh 0"></div></div></div>`,
  stars: () => `<div class="scr" style="font-size:58cqh;gap:12cqw">${star('#ffd23f')}${star('#ffd23f')}</div>`,
  spiral: (c = '#7dff9b') => `<div class="scr" style="gap:14cqw">${spiral(c)}${spiral(c)}</div>`,
  flat: (c = '#7dff9b') => `<div class="scr" style="flex-direction:column;gap:14cqh"><div style="display:flex;gap:22cqw"><i style="width:24cqw;height:15cqh;background:${c};border-radius:4cqh"></i><i style="width:24cqw;height:15cqh;background:${c};border-radius:4cqh"></i></div><i style="width:25cqw;height:7cqh;background:${c};border-radius:3cqh"></i></div>`,
  blink: (c = '#7dff9b') => `<div class="scr" style="flex-direction:column;gap:18cqh"><div style="display:flex;gap:22cqw"><i style="width:24cqw;height:4cqh;background:${c}"></i><i style="width:24cqw;height:4cqh;background:${c}"></i></div><i style="width:25cqw;height:7cqh;background:${c};border-radius:3cqh"></i></div>`,
  door: () => `<div class="scr" style="gap:4cqw;color:#ff3b4f;font:900 46cqh/1 ${NUM}">402<span style="color:#fff">→</span><span style="font-size:52cqh">🪙</span></div>`,
  squint402: () => `<div class="scr"><span style="color:#ff3b4f;font:900 64cqh/1 ${NUM};text-shadow:0 0 6cqh #ff3b4f;display:inline-block;transform:scaleY(.62)">402</span></div>`,
  emoji: e => `<div class="scr" style="font-size:62cqh">${e}</div>`,
}
const star = c => `<svg width="1em" height="1em" viewBox="-10 -10 20 20"><path d="M0 -9 L2.6 -2.8 L9 -2.8 L3.8 1.2 L5.6 8 L0 4 L-5.6 8 L-3.8 1.2 L-9 -2.8 L-2.6 -2.8Z" fill="${c}"/></svg>`
const spiral = c => `<svg width="62cqh" height="62cqh" viewBox="-12 -12 24 24"><path d="M0 0 m0 -1 a1 1 0 1 1 -.1 0 m0 -3 a4 4 0 1 1 -4 4 m-3 0 a7 7 0 1 1 7 7" stroke="${c}" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>`

/** 胸牌号码区变账单 */
export const badgeBill = () => `<div style="width:100%;height:100%;background:#fff3c4;border:.12em dashed #c23;border-radius:.3em;display:flex;align-items:center;justify-content:center;font:900 62cqh/1 ${CN};color:#c23;white-space:nowrap">${L('账单 $402', 'BILL $402')}</div>`

/** 价签：两个大按钮（整块 / 每口），press 为 0..1 的按下程度 */
export function priceBoard() {
  const el = h('div.price', {},
    h('div.pb.whole', {}, h('b', {}, L('整块', 'Whole slice')), h('span', {}, '$1.00')),
    h('div.pb.bite', {}, h('b', {}, L('每口', 'Per bite')), h('span', {}, '$0.006')))
  return el
}
/** 电脑报错弹窗 */
export function errWin(text) {
  return h('div.err', {}, h('div.err-t', {}, h('span', {}, '⚠'), L(' 错误', ' Error')), h('div.err-b', {}, text), h('div.err-k', {}, h('span', {}, L('确定', 'OK'))))
}
/** 卷轴：封面 + 越拉越长的纸 */
export function scroll() {
  return h('div.scroll', {}, h('div.scroll-cap', {}, L('1997 · 网络规矩大全', '1997 · THE INTERNET RULEBOOK')), h('div.scroll-paper', { html: '<i></i>'.repeat(40) }))
}
/** 数字小人（候诊室里的号码） */
export function numGuy(n, label, color) {
  return h('div.numguy', {}, h('div.ng-b', { style: { background: color } }, h('span.ng-eyes', { html: '<i></i><i></i>' }), h('div.ng-n', {}, n)), h('div.ng-l', {}, label))
}
/** 门：屏幕上写 402 先给钱 */
export function door402() {
  return h('div.door', {}, h('div.door-scr', {}, h('div.d4', {}, '402'), h('div.d5', {}, L('先给钱', 'PAY FIRST'))), h('div.door-leaf'), h('div.door-knob'))
}
/** 路人剪影（举着钱包） */
export function person() {
  return frag(`<svg class="person" width="200" height="420" viewBox="0 0 200 420"><circle cx="100" cy="60" r="48" fill="#8a93b8"/><rect x="40" y="118" width="120" height="190" rx="50" fill="#8a93b8"/><rect x="50" y="290" width="38" height="120" rx="19" fill="#7a83a8"/><rect x="112" y="290" width="38" height="120" rx="19" fill="#7a83a8"/><g class="arm"><rect x="140" y="140" width="30" height="110" rx="15" fill="#7a83a8"/><g class="wallet"><rect x="132" y="236" width="70" height="50" rx="8" fill="#a0522d"/><rect x="132" y="236" width="70" height="16" rx="6" fill="#8b4513"/></g></g><circle cx="84" cy="56" r="6" fill="#2b2340"/><circle cx="116" cy="56" r="6" fill="#2b2340"/></svg>`)
}
/** 小票 */
export function receipt(lines) {
  return h('div.receipt', {}, ...lines.map(([t, cls]) => h('div' + (cls ? '.' + cls : ''), {}, t)))
}
/** 绿色确认章 */
export function stamp(size = 90) {
  return frag(`<svg class="stamp" width="${size}" height="${size}" viewBox="-50 -50 100 100"><circle r="44" fill="#3ccf6e"/><circle r="36" fill="none" stroke="#fff" stroke-width="4" opacity=".7"/><path d="M-20 0 l13 14 l28 -30" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`)
}
/** 冒烟（三团） */
export function smoke(size = 160) {
  return frag(`<svg class="smokep" width="${size}" height="${size}" viewBox="0 0 100 100"><g fill="#aab1bf"><circle class="p1" cx="30" cy="76" r="14" opacity=".8"/><circle class="p2" cx="48" cy="52" r="18" opacity=".6"/><circle class="p3" cx="70" cy="26" r="20" opacity=".45"/></g></svg>`)
}
/** 披萨（整块） */
export function pizza(size = 160, bites = 0) {
  const bite = Array.from({ length: bites }, (_, i) => `<circle cx="${30 + i * 22}" cy="${8 + (i % 2) * 6}" r="16" fill="var(--bite-bg,#0000)"/>`).join('')
  return frag(`<svg class="pizza" width="${size}" height="${size}" viewBox="0 0 160 160"><path d="M80 150 L10 20 Q80 -10 150 20Z" fill="#ffcf6b"/><path d="M10 20 Q80 -10 150 20 L144 32 Q80 4 16 32Z" fill="#d98a3a"/><circle cx="62" cy="50" r="12" fill="#e2463b"/><circle cx="98" cy="62" r="11" fill="#e2463b"/><circle cx="78" cy="96" r="10" fill="#e2463b"/><circle cx="56" cy="78" r="5" fill="#3a8f3a"/><circle cx="104" cy="40" r="5" fill="#3a8f3a"/>${bite}</svg>`)
}
/** 小硬币（U 老师同款蓝色美元币） */
export function coin(size = 60) {
  return frag(`<svg class="coin" width="${size}" height="${size}" viewBox="-20 -20 40 40"><circle r="18" fill="#2a64c8"/><circle r="14" fill="#4f95f5"/><text y="6.5" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="18" fill="#fff">$</text></svg>`)
}
/** 茶杯 */
export function teacup(size = 90) {
  return frag(`<svg class="cup" width="${size}" height="${size}" viewBox="0 0 100 100"><path d="M18 40 H74 V62 Q74 86 46 86 Q18 86 18 62Z" fill="#fff"/><path d="M74 48 Q92 48 90 62 Q88 74 72 72" stroke="#fff" stroke-width="7" fill="none"/><ellipse cx="46" cy="40" rx="28" ry="6" fill="#b5651d"/><path class="steam" d="M36 30 q-6 -8 0 -16 t0 -16 M54 30 q-6 -8 0 -16 t0 -16" stroke="#fff" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/></svg>`)
}
/** 作业本 */
export function notebook(w = 150) {
  return h('div.notebook', { style: { width: w + 'px', height: w * 1.25 + 'px' } }, h('div.nb-t', {}, L('作业', 'HOMEWORK')), h('div.nb-lines', { html: '<i></i>'.repeat(6) }), h('div.nb-marks'))
}
/** 蜘蛛网 */
export function web(size = 140) {
  let d = ''
  for (let a = 0; a < 6; a++) { const r = a * Math.PI / 5; d += `M0 0 L${(Math.cos(r) * 100).toFixed(1)} ${(Math.sin(r) * 100).toFixed(1)} ` }
  for (const r of [25, 50, 75, 98]) { d += 'M' + Array.from({ length: 6 }, (_, a) => `${(Math.cos(a * Math.PI / 5) * r).toFixed(1)} ${(Math.sin(a * Math.PI / 5) * r).toFixed(1)}`).join(' Q0 0 ').replace(/ Q0 0 /g, ' L') + ' ' }
  return frag(`<svg class="web" width="${size}" height="${size}" viewBox="-4 -4 108 108"><path d="${d}" stroke="#fff" stroke-width="2" fill="none" opacity=".75"/></svg>`)
}
/** 日历（翻页） */
export function calendar() { return h('div.cal', {}, h('div.cal-top'), h('div.cal-y', {}, '1997')) }
/** 计数器 */
export function counter(label) { return h('div.counter', {}, h('div.cn-l', {}, label), h('div.cn-n', {}, '1')) }
/** 爆炸 */
export function boom(size = 600) {
  let pts = ''
  for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, r = i % 2 ? 46 : 100; pts += `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)} ` }
  return frag(`<svg class="boom" width="${size}" height="${size}" viewBox="-110 -110 220 220"><polygon points="${pts}" fill="#ffd23f"/><polygon points="${pts}" fill="#ff7a2a" transform="scale(.62) rotate(7)"/><text y="14" text-anchor="middle" font-family="Avenir Next, PingFang SC, sans-serif" font-weight="900" font-size="38" fill="#fff">${L('轰！', 'BOOM!')}</text></svg>`)
}
/** 垃圾桶 */
export function trashcan() {
  return frag(`<svg class="trash" width="120" height="150" viewBox="0 0 120 150"><g class="lid"><rect x="6" y="8" width="108" height="16" rx="6" fill="#8a93a8"/><rect x="48" y="0" width="24" height="10" rx="4" fill="#8a93a8"/></g><path d="M14 28 H106 L98 146 H22Z" fill="#6b7389"/><path d="M40 40 V134 M60 40 V134 M80 40 V134" stroke="#555c70" stroke-width="5"/></svg>`)
}
/** 光芒（天使合唱时背后的光） */
export function rays(size = 700) {
  let p = ''
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; p += `<path d="M0 0 L${(Math.cos(a - .09) * 100).toFixed(1)} ${(Math.sin(a - .09) * 100).toFixed(1)} L${(Math.cos(a + .09) * 100).toFixed(1)} ${(Math.sin(a + .09) * 100).toFixed(1)}Z"/>` }
  return frag(`<svg class="rays" width="${size}" height="${size}" viewBox="-100 -100 200 200"><g fill="#fff6c8" opacity=".35">${p}</g><circle r="30" fill="#fff6c8" opacity=".35"/></svg>`)
}
/** 风滚草（其实是一粒披萨渣） */
export function crumb(size = 90) {
  return frag(`<svg class="crumb" width="${size}" height="${size}" viewBox="-50 -50 100 100"><circle r="40" fill="#d98a3a"/><circle r="32" fill="#ffcf6b"/><circle cx="-10" cy="-8" r="9" fill="#e2463b"/><circle cx="12" cy="10" r="7" fill="#e2463b"/><path d="M-36 -10 Q0 -50 36 -6 M-30 20 Q0 50 32 18" stroke="#b5651d" stroke-width="4" fill="none"/></svg>`)
}
/** 便签牌 */
export function sign(main, sub = '') { return h('div.signb', {}, h('div', {}, main), sub ? h('div.sg-s', {}, sub) : null) }
/** 音符 */
export function notes() { return h('div.notes', {}, '♪ ♫ ♪') }
export { LANG }
