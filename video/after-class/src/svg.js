// 角色 SVG（定稿形象，原样移植）：主角 coinSVG / botSVG 来自 video/night-school/src/cast.js，
// 配角来自 docs/plans/assets/after-class/cast.js（wrapSVG 高度改为与 viewBox 等比，脚底贴齐容器底边）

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

let _pid = 0
const PINK = '#2b2340'
const eyeP = (x, y, rx = 12, ry = 16) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${PINK}"/><circle cx="${x - 4}" cy="${y - 6}" r="5" fill="#fff"/><circle cx="${x + 4}" cy="${y + 6}" r="2.4" fill="#fff"/>`
const blushP = (x1, x2, y) => `<ellipse cx="${x1}" cy="${y}" rx="14" ry="8" fill="#ff8fb1" opacity=".75"/><ellipse cx="${x2}" cy="${y}" rx="14" ry="8" fill="#ff8fb1" opacity=".75"/>`
const star5 = (cx, cy, r, fill) => {
  let d = ''
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r
    d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(1) + ' ' + (cy + rr * Math.sin(a)).toFixed(1)
  }
  return `<path d="${d}Z" fill="${fill}"/>`
}
const wrapSVG = (inner, size, vbw = 300) => `<svg width="${size}" height="${size * 340 / vbw}" viewBox="0 -20 ${vbw} 340" style="overflow:visible">${inner}</svg>`

/** 欧元表妹：薄荷绿欧元币，头顶一圈小金星（代替 U 老师的弧），贝雷帽，长睫毛，端着小茶杯 */
function euroSVG(size = 240) {
  const u = 'e' + (++_pid)
  let s = `<defs><radialGradient id="${u}g" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#a8f2dd"/><stop offset=".5" stop-color="#34bf9f"/><stop offset="1" stop-color="#16876f"/></radialGradient></defs>`
  // 头顶星环
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + i * Math.PI / 8
    s += star5(150 + 120 * Math.cos(a), 70 + 34 * Math.sin(a), 9, '#ffd23f')
  }
  s += `<ellipse cx="124" cy="306" rx="16" ry="9" fill="#11705c"/><ellipse cx="176" cy="306" rx="16" ry="9" fill="#11705c"/>`
  s += `<ellipse cx="48" cy="210" rx="14" ry="19" fill="#1d9b80" transform="rotate(20 48 210)"/>`
  // 右手端茶杯
  s += `<ellipse cx="254" cy="206" rx="14" ry="14" fill="#1d9b80"/><path d="M240 180 h34 l-4 22 a10 10 0 0 1 -10 8 h-6 a10 10 0 0 1 -10 -8z" fill="#fff"/><path d="M274 186 a8 8 0 0 1 0 14" stroke="#fff" stroke-width="4" fill="none"/><path d="M250 172 q4 -8 0 -14 M262 172 q4 -8 0 -14" stroke="#fff" stroke-width="2.5" fill="none" opacity=".6"/>`
  s += `<circle cx="150" cy="196" r="106" fill="#128a72"/><circle cx="150" cy="196" r="99" fill="none" stroke="#bff5e6" stroke-width="6" stroke-dasharray="3 6" opacity=".5"/><circle cx="150" cy="196" r="90" fill="url(#${u}g)"/>`
  s += `<ellipse cx="112" cy="142" rx="30" ry="15" fill="#fff" opacity=".22" transform="rotate(-30 112 142)"/>`
  s += `<text x="150" y="156" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="36" fill="#fff">€</text>`
  // 贝雷帽
  s += `<path d="M92 112 Q120 66 196 82 Q224 92 214 108 Q160 96 92 112Z" fill="#8a2f55"/><circle cx="168" cy="76" r="6" fill="#8a2f55"/>`
  s += blushP(104, 196, 226)
  // 半垂眼 + 睫毛
  const e = (x) => eyeP(x, 198, 11, 14) + `<path d="M${x - 14} 190 Q${x} 180 ${x + 14} 190" stroke="#128a72" stroke-width="9" fill="none" stroke-linecap="round"/>`
  s += e(124) + e(176)
  s += `<path d="M104 186 l-8 -6 M108 182 l-5 -8 M196 186 l8 -6 M192 182 l5 -8" stroke="${PINK}" stroke-width="3" stroke-linecap="round"/>`
  s += `<path d="M140 232 Q154 240 164 228" stroke="${PINK}" stroke-width="4.5" fill="none" stroke-linecap="round"/>`
  return wrapSVG(s, size)
}

/** 橙叔：橙色老比特币，斜挎一条透明“包装纸”带子打着蝴蝶结（代币化），鸭舌帽、大白胡子、拄拐 */
function btcSVG(size = 240, { hat = true } = {}) {
  const u = 'b' + (++_pid)
  let s = `<defs><radialGradient id="${u}g" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#ffd08a"/><stop offset=".5" stop-color="#f7931a"/><stop offset="1" stop-color="#cf6a0c"/></radialGradient></defs>`
  s += `<ellipse cx="120" cy="306" rx="20" ry="10" fill="#8f4a0a"/><ellipse cx="182" cy="306" rx="20" ry="10" fill="#8f4a0a"/>`
  // 拐杖
  s += `<path d="M30 306 V170 q0 -22 22 -22" stroke="#7a4a26" stroke-width="9" fill="none" stroke-linecap="round"/>`
  s += `<ellipse cx="34" cy="200" rx="15" ry="15" fill="#d9760f"/><ellipse cx="268" cy="210" rx="15" ry="20" fill="#d9760f" transform="rotate(-20 268 210)"/>`
  s += `<circle cx="150" cy="192" r="116" fill="#c2620c"/><circle cx="150" cy="192" r="108" fill="none" stroke="#ffd9a8" stroke-width="7" stroke-dasharray="3 6" opacity=".5"/><circle cx="150" cy="192" r="98" fill="url(#${u}g)"/>`
  // 自己画的 B 加两道竖线，不依赖字体里有没有 ₿
  s += `<g transform="translate(150 140)"><path d="M-5 -26 v-7 M5 -26 v-7 M-5 18 v7 M5 18 v7" stroke="#fff" stroke-width="4"/><text y="14" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="36" fill="#fff">B</text></g>`
  // 鸭舌帽（第 3 集由舞台另叠一顶会被风吹下来的，这里不画，免得两顶帽子）
  if (hat) s += `<path d="M66 124 Q70 40 150 34 Q230 40 234 124 Z" fill="#6b6f80"/><circle cx="150" cy="38" r="8" fill="#555a6b"/><path d="M206 116 Q256 110 268 128 Q232 130 208 126Z" fill="#555a6b"/><path d="M68 122 H232" stroke="#4a4e5e" stroke-width="7"/>`
  // 眉毛、困倦眼
  s += `<path d="M100 172 q20 -14 40 -2 M160 170 q20 -12 40 2" stroke="#eeeeee" stroke-width="9" fill="none" stroke-linecap="round"/>`
  s += `<path d="M108 192 Q122 202 136 192" stroke="${PINK}" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M164 192 Q178 202 192 192" stroke="${PINK}" stroke-width="6" fill="none" stroke-linecap="round"/>`
  s += blushP(96, 204, 214)
  // 大胡子
  s += `<path d="M150 214 Q126 204 104 220 Q96 236 112 238 Q132 236 150 224 Q168 236 188 238 Q204 236 196 220 Q174 204 150 214Z" fill="#f2f2f2"/>`
  // 透明包装带 + 蝴蝶结
  s += `<path d="M40 252 L262 234 L262 260 L46 278Z" fill="#dff4ff" opacity=".45"/><path d="M40 252 L262 234" stroke="#fff" stroke-width="2" opacity=".8"/>`
  s += `<g transform="translate(214 250)" fill="#ff5d8a"><path d="M0 0 L-28 -16 L-26 14Z"/><path d="M0 0 L28 -16 L26 14Z"/><circle r="8"/></g>`
  return wrapSVG(s, size)
}

/** 贩卖机：一台只认代码的自动贩卖机，顶部屏幕是脸（死板的平眼），玻璃柜里是币和方块，侧面投币口 */
function vendSVG(size = 240) {
  const u = 'v' + (++_pid)
  let s = `<defs><linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a4f80"/><stop offset="1" stop-color="#262a4c"/></linearGradient></defs>`
  s += `<rect x="86" y="292" width="26" height="18" rx="6" fill="#1a1d36"/><rect x="188" y="292" width="26" height="18" rx="6" fill="#1a1d36"/>`
  s += `<path d="M58 170 q-26 10 -30 40" stroke="#7d84b8" stroke-width="10" fill="none" stroke-linecap="round"/><circle cx="28" cy="214" r="10" fill="#7d84b8"/>`
  s += `<path d="M242 170 q26 10 30 40" stroke="#7d84b8" stroke-width="10" fill="none" stroke-linecap="round"/><circle cx="272" cy="214" r="10" fill="#7d84b8"/>`
  s += `<rect x="56" y="6" width="188" height="292" rx="28" fill="url(#${u}b)"/>`
  s += `<rect x="56" y="6" width="188" height="20" rx="10" fill="#ffd23f"/><text x="150" y="21" text-anchor="middle" font-family="Menlo, monospace" font-weight="700" font-size="14" fill="#2b2340">VENDO</text>`
  // 屏幕脸：死板的平眼
  s += `<rect x="78" y="38" width="144" height="70" rx="16" fill="#10152e"/>`
  s += `<rect x="100" y="64" width="34" height="10" rx="4" fill="#7dff9b"/><rect x="166" y="64" width="34" height="10" rx="4" fill="#7dff9b"/><rect x="132" y="88" width="36" height="5" rx="2.5" fill="#7dff9b"/>`
  // 玻璃柜
  s += `<rect x="78" y="120" width="106" height="128" rx="12" fill="#bfe9ff" opacity=".18"/>`
  const item = (x, y, c, sq) => sq ? `<rect x="${x - 10}" y="${y - 10}" width="20" height="20" rx="4" fill="${c}"/>` : `<circle cx="${x}" cy="${y}" r="10" fill="${c}"/>`
  ;[[146, ['#4f95f5', '#4f95f5', '#4f95f5']], [186, ['#34bf9f', '#f7931a', '#ff5d8a']], [226, ['#ffd23f', '#9b8cff', '#ffd23f']]].forEach(([y, cs], r) => {
    s += `<rect x="84" y="${y + 13}" width="94" height="4" rx="2" fill="#9aa3d8"/>`
    cs.forEach((c, i) => { s += item(104 + i * 28, y, c, r === 2) })
  })
  s += `<path d="M90 128 L120 128 L96 160Z" fill="#fff" opacity=".15"/>`
  // 右侧投币口和按键
  s += `<rect x="194" y="124" width="38" height="54" rx="8" fill="#1a1d36"/><rect x="209" y="132" width="8" height="24" rx="3" fill="#000"/><text x="213" y="172" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="10" fill="#4f95f5">USDC</text>`
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) s += `<circle cx="${204 + c * 18}" cy="${194 + r * 16}" r="6" fill="${r === 2 && c === 1 ? '#ff5d8a' : '#9aa3d8'}"/>`
  // 取物口
  s += `<rect x="78" y="258" width="106" height="26" rx="8" fill="#10152e"/>`
  return wrapSVG(s, size)
}

/** 钓鱼佬：竖领风衣 + 礼帽 + 墨镜，假胡子用胶带粘着，鱼竿上吊着一个“APPROVE”按钮，胸牌拼错成 0FFICIAL */
function phishSVG(size = 240) {
  const u = 'p' + (++_pid)
  let s = `<defs><linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a68c0"/><stop offset="1" stop-color="#4b3d8a"/></linearGradient></defs>`
  // 鱼竿和鱼线
  s += `<path d="M232 200 L286 30" stroke="#7a4a26" stroke-width="6" stroke-linecap="round"/><path d="M286 30 Q300 80 296 150" stroke="#ddd" stroke-width="1.5" fill="none"/>`
  s += `<g transform="translate(296 168)"><rect x="-38" y="-14" width="76" height="30" rx="15" fill="#3ccf6e"/><text y="6" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="13" fill="#fff">APPROVE ✓</text><path d="M0 -14 v-6 a6 6 0 1 1 6 -6" stroke="#ccc" stroke-width="3" fill="none"/></g>`
  s += `<ellipse cx="118" cy="306" rx="20" ry="10" fill="#2b2340"/><ellipse cx="182" cy="306" rx="20" ry="10" fill="#2b2340"/>`
  // 风衣身体
  s += `<path d="M96 120 Q70 220 66 300 H234 Q230 220 204 120 Z" fill="url(#${u}c)"/>`
  s += `<path d="M150 170 V300" stroke="#3a2f6e" stroke-width="3"/><circle cx="140" cy="210" r="5" fill="#ffd23f"/><circle cx="140" cy="246" r="5" fill="#ffd23f"/>`
  s += `<ellipse cx="234" cy="204" rx="14" ry="14" fill="#5a4aa0"/><ellipse cx="62" cy="214" rx="14" ry="19" fill="#5a4aa0" transform="rotate(20 62 214)"/>`
  // 胸牌
  s += `<rect x="162" y="196" width="56" height="22" rx="5" fill="#fff"/><text x="190" y="212" text-anchor="middle" font-family="Avenir Next Condensed, sans-serif" font-weight="800" font-size="13" fill="#e23c3c">0FFICIAL</text>`
  // 头（藏在领子和帽子里的阴影）
  s += `<ellipse cx="150" cy="118" rx="62" ry="58" fill="#3a2f63"/>`
  s += `<path d="M86 132 L112 176 L150 160 L188 176 L214 132 L190 150 L150 142 L110 150Z" fill="#6a58b0"/>`
  // 礼帽
  s += `<ellipse cx="150" cy="70" rx="86" ry="16" fill="#1f1930"/><path d="M104 70 V16 Q150 2 196 16 V70Z" fill="#1f1930"/><rect x="104" y="52" width="92" height="12" fill="#ff5d8a"/>`
  // 墨镜
  s += `<rect x="108" y="92" width="38" height="24" rx="9" fill="#0b0a12"/><rect x="154" y="92" width="38" height="24" rx="9" fill="#0b0a12"/><path d="M146 100 h8" stroke="#0b0a12" stroke-width="4"/><path d="M114 98 l10 0" stroke="#fff" stroke-width="3" opacity=".7" stroke-linecap="round"/>`
  // 假胡子 + 胶带
  s += `<path d="M150 128 Q130 120 112 134 Q122 142 150 136 Q178 142 188 134 Q170 120 150 128Z" fill="#5a3a22"/>`
  s += `<rect x="138" y="122" width="24" height="9" rx="2" fill="#f3e2b0" opacity=".9" transform="rotate(-8 150 126)"/>`
  return wrapSVG(s, size, 320)
}

/** 钓鱼佬·外卖小哥扮相（第 2 集起）：背外卖箱、戴头盔（礼帽从头盔里顶出来）、0FFICIAL 胸牌；不带鱼竿（鱼竿是单独道具）。
 *  beard=false 为假胡子掉了的样子；box 为外卖箱上的字（按语言传入） */
function phishCourierSVG(size = 300, { beard = true, box = 'FREE PIZZA' } = {}) {
  const u = 'p' + (++_pid)
  let s = `<defs><linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a68c0"/><stop offset="1" stop-color="#4b3d8a"/></linearGradient></defs>`
  // 外卖箱（背在身后，露在右边）和背带
  s += `<g transform="rotate(6 250 150)"><rect x="196" y="92" width="104" height="112" rx="12" fill="#ffb43a"/><rect x="196" y="92" width="104" height="24" rx="10" fill="#ff8f1f"/>`
  const words = box.includes(' ') ? box.split(' ') : [box]  // 英文分两行，避免被身体挡住
  s += words.map((w, i) => `<text x="${words.length > 1 ? 262 : 252}" y="${(words.length > 1 ? 146 : 160) + i * 20}" text-anchor="middle" font-family="PingFang SC, Avenir Next, sans-serif" font-weight="900" font-size="${words.length > 1 ? 18 : 21}" fill="#7a3a00">${w}</text>`).join('') + `<circle cx="252" cy="186" r="9" fill="#e2463b"/></g>`
  s += `<ellipse cx="118" cy="306" rx="20" ry="10" fill="#2b2340"/><ellipse cx="182" cy="306" rx="20" ry="10" fill="#2b2340"/>`
  // 风衣身体
  s += `<path d="M96 120 Q70 220 66 300 H234 Q230 220 204 120 Z" fill="url(#${u}c)"/>`
  s += `<path d="M150 170 V300" stroke="#3a2f6e" stroke-width="3"/><circle cx="140" cy="210" r="5" fill="#ffd23f"/><circle cx="140" cy="246" r="5" fill="#ffd23f"/>`
  s += `<path d="M196 130 L110 290" stroke="#2b2340" stroke-width="9" stroke-linecap="round" opacity=".55"/>`
  s += `<ellipse cx="234" cy="204" rx="14" ry="14" fill="#5a4aa0"/><ellipse cx="62" cy="214" rx="14" ry="19" fill="#5a4aa0" transform="rotate(20 62 214)"/>`
  // 胸牌
  s += `<rect x="162" y="196" width="56" height="22" rx="5" fill="#fff"/><text x="190" y="212" text-anchor="middle" font-family="Avenir Next Condensed, sans-serif" font-weight="800" font-size="13" fill="#e23c3c">0FFICIAL</text>`
  // 头（阴影）与领子
  s += `<ellipse cx="150" cy="118" rx="62" ry="58" fill="#3a2f63"/>`
  s += `<path d="M86 132 L112 176 L150 160 L188 176 L214 132 L190 150 L150 142 L110 150Z" fill="#6a58b0"/>`
  // 礼帽从头盔顶上的洞里顶出来
  s += `<ellipse cx="150" cy="34" rx="40" ry="8" fill="#1f1930"/><path d="M126 34 V-6 Q150 -14 174 -6 V34Z" fill="#1f1930"/><rect x="126" y="20" width="48" height="8" fill="#ff5d8a"/>`
  // 头盔
  s += `<path d="M84 100 Q84 30 150 28 Q216 30 216 100 Z" fill="#ffd23f"/><path d="M84 100 Q84 30 150 28" stroke="#fff" stroke-width="6" fill="none" opacity=".35" stroke-linecap="round"/>`
  s += `<rect x="80" y="92" width="140" height="12" rx="6" fill="#e0a800"/><ellipse cx="150" cy="40" rx="30" ry="9" fill="#e0a800"/>`
  // 墨镜
  s += `<rect x="108" y="104" width="38" height="22" rx="9" fill="#0b0a12"/><rect x="154" y="104" width="38" height="22" rx="9" fill="#0b0a12"/><path d="M146 112 h8" stroke="#0b0a12" stroke-width="4"/><path d="M114 110 l10 0" stroke="#fff" stroke-width="3" opacity=".7" stroke-linecap="round"/>`
  // 头盔带
  s += `<path d="M90 104 Q96 150 120 162 M210 104 Q204 150 180 162" stroke="#2b2340" stroke-width="4" fill="none"/>`
  if (beard) {
    s += `<path d="M150 136 Q130 128 112 142 Q122 150 150 144 Q178 150 188 142 Q170 128 150 136Z" fill="#5a3a22"/>`
    s += `<rect x="138" y="130" width="24" height="9" rx="2" fill="#f3e2b0" opacity=".9" transform="rotate(-8 150 134)"/>`
  } else {
    s += `<path d="M136 146 Q150 152 164 146" stroke="#ffd1ea" stroke-width="4" fill="none" stroke-linecap="round"/>`
  }
  return wrapSVG(s, size, 320)
}

/** 闪电快递：带闪电的纸箱快递员，压低的帽子、冲刺姿势、身后速度线，箱角贴着“已确认”绿勾 */
function zapSVG(size = 240) {
  let s = ''
  // 速度线
  ;[[150, 70], [190, 90], [230, 60]].forEach(([y, w], i) => { s += `<path d="M${40 - w} ${y} H40" stroke="#3ad6ff" stroke-width="${8 - i * 2}" stroke-linecap="round" opacity="${.8 - i * .2}"/>` })
  // 跑动的腿
  s += `<path d="M120 254 L96 290" stroke="#2b2340" stroke-width="12" stroke-linecap="round"/><ellipse cx="90" cy="296" rx="20" ry="10" fill="#ff5d8a" transform="rotate(-15 90 296)"/>`
  s += `<path d="M182 254 L214 284" stroke="#2b2340" stroke-width="12" stroke-linecap="round"/><ellipse cx="224" cy="292" rx="20" ry="10" fill="#ff5d8a" transform="rotate(20 224 292)"/>`
  s += `<ellipse cx="60" cy="188" rx="14" ry="19" fill="#c98a45" transform="rotate(-50 60 188)"/><ellipse cx="248" cy="170" rx="14" ry="19" fill="#c98a45" transform="rotate(40 248 170)"/>`
  // 纸箱身体（略前倾）
  s += `<g transform="rotate(6 150 180)"><rect x="64" y="96" width="172" height="164" rx="16" fill="#e0a865"/><path d="M64 120 H236" stroke="#c98a45" stroke-width="3"/><rect x="136" y="96" width="28" height="164" fill="#f1cf9a" opacity=".7"/>`
  s += `<path d="M96 238 L120 196 L106 196 L128 150 L114 196 L130 196 Z" fill="#ffd23f"/>`
  s += `<path d="M148 168 l26 -10 M196 158 l26 10" stroke="#2b2340" stroke-width="6" stroke-linecap="round"/>`
  s += eyeP(162, 184, 10, 13) + eyeP(208, 184, 10, 13)
  s += `<path d="M168 214 Q186 230 206 214 Z" fill="#7a2b44"/>`
  s += `<ellipse cx="152" cy="206" rx="10" ry="6" fill="#ff8fb1" opacity=".75"/><ellipse cx="222" cy="206" rx="10" ry="6" fill="#ff8fb1" opacity=".75"/>`
  s += `<g transform="translate(220 246)"><circle r="18" fill="#3ccf6e"/><path d="M-8 0 l5 6 l11 -12" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`
  // 帽子
  s += `<path d="M84 98 Q150 40 216 98Z" fill="#3a6ef0"/><path d="M200 94 Q244 92 256 104 Q226 104 206 100Z" fill="#2a54c4"/><path d="M146 58 l-8 16 h8 l-6 14 l16 -20 h-8 l6 -10z" fill="#ffd23f"/></g>`
  return wrapSVG(s, size)
}

/** 窜天猴：咋咋呼呼的小火箭 meme 币，大小眼、张嘴大喊，屁股冒火，头顶便签上的名字被划掉重写 */
function memeSVG(size = 240, { note = true } = {}) {
  const u = 'm' + (++_pid)
  let s = `<defs><linearGradient id="${u}r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#ffd6e6"/></linearGradient></defs>`
  // 火焰
  s += `<path d="M118 256 Q150 340 182 256Z" fill="#ff8a2a"/><path d="M132 256 Q150 314 168 256Z" fill="#ffd23f"/>`
  s += `<g fill="#ffd23f"><circle cx="104" cy="292" r="4"/><circle cx="198" cy="300" r="5"/><circle cx="120" cy="318" r="3"/></g>`
  // 尾翼
  s += `<path d="M104 190 L60 258 L110 250Z" fill="#ffd23f"/><path d="M196 190 L240 258 L190 250Z" fill="#ffd23f"/>`
  // 箭身
  s += `<path d="M150 30 Q206 90 200 250 H100 Q94 90 150 30Z" fill="url(#${u}r)"/>`
  s += `<path d="M150 30 Q178 56 190 92 H110 Q122 56 150 30Z" fill="#ff4f6d"/>`
  s += `<rect x="100" y="232" width="100" height="18" fill="#ff4f6d"/>`
  // 舷窗脸：大小眼 + 大喊
  s += `<circle cx="150" cy="150" r="46" fill="#1d2444"/>`
  s += `<circle cx="132" cy="140" r="15" fill="#fff"/><circle cx="135" cy="143" r="7" fill="${PINK}"/><circle cx="170" cy="142" r="9" fill="#fff"/><circle cx="168" cy="144" r="4" fill="${PINK}"/>`
  s += `<path d="M130 166 Q150 196 172 166 Z" fill="#ff4f6d"/><path d="M140 178 Q150 186 160 178" fill="#ff9fb0"/>`
  s += `<ellipse cx="114" cy="196" rx="10" ry="6" fill="#ff8fb1" opacity=".75"/><ellipse cx="186" cy="196" rx="10" ry="6" fill="#ff8fb1" opacity=".75"/>`
  // 头顶便签：名字划掉重写（虚构代号）；第 4 集由舞台另贴可换的便利贴，这里不画
  if (note) s += `<g transform="translate(222 30) rotate(10)"><rect x="-40" y="-26" width="80" height="54" rx="4" fill="#fff59a"/><text y="-6" text-anchor="middle" font-family="Marker Felt, sans-serif" font-size="15" fill="#888">$ZOOM</text><path d="M-26 -11 H26" stroke="#e23c3c" stroke-width="3"/><text y="18" text-anchor="middle" font-family="Marker Felt, sans-serif" font-size="17" fill="#2b2340">$ZOOMZ</text></g>`
  // 手臂挥舞
  s += `<ellipse cx="86" cy="140" rx="12" ry="18" fill="#ffc2d6" transform="rotate(-40 86 140)"/><ellipse cx="214" cy="120" rx="12" ry="18" fill="#ffc2d6" transform="rotate(40 214 120)"/>`
  return wrapSVG(s, size)
}

/** U 老师背面（第 4 集转身亮地址）：同一枚硬币，没有脸，背上留出地址牌位置（地址牌由舞台叠加） */
function coinBackSVG(size = 300) {
  let s = `<ellipse cx="122" cy="306" rx="18" ry="10" fill="#1b4fa8"/><ellipse cx="178" cy="306" rx="18" ry="10" fill="#1b4fa8"/>`
  s += `<ellipse cx="34" cy="206" rx="15" ry="20" fill="#2a6ad6" transform="rotate(20 34 206)"/><ellipse cx="266" cy="206" rx="15" ry="20" fill="#2a6ad6" transform="rotate(-20 266 206)"/>`
  s += `<circle cx="150" cy="190" r="118" fill="#2a64c8"/><circle cx="150" cy="190" r="111" fill="none" stroke="#9cc8ff" stroke-width="7" stroke-dasharray="3 6" opacity=".55"/><circle cx="150" cy="190" r="100" fill="#3474d8"/>`
  return `<svg width="${size}" height="${size * 340 / 310}" viewBox="0 -20 310 340" style="overflow:visible">${s}</svg>`  // 与正面同一个画框
}
/** 窜天猴背面：箭身、尾翼、火焰，没有舷窗脸（背上的抄本由舞台叠加） */
function memeBackSVG(size = 240) {
  let s = `<path d="M118 256 Q150 340 182 256Z" fill="#ff8a2a"/><path d="M132 256 Q150 314 168 256Z" fill="#ffd23f"/>`
  s += `<path d="M104 190 L60 258 L110 250Z" fill="#ffd23f"/><path d="M196 190 L240 258 L190 250Z" fill="#ffd23f"/>`
  s += `<path d="M150 30 Q206 90 200 250 H100 Q94 90 150 30Z" fill="#ffe3ee"/><path d="M150 30 Q178 56 190 92 H110 Q122 56 150 30Z" fill="#ff4f6d"/><rect x="100" y="232" width="100" height="18" fill="#ff4f6d"/>`
  return wrapSVG(s, size)
}

export { euroSVG, btcSVG, vendSVG, phishSVG, phishCourierSVG, zapSVG, memeSVG, coinBackSVG, memeBackSVG }
