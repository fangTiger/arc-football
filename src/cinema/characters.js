// 原创矢量角色：U 老师（Prof. U）与小 402
// U 老师是一枚蓝色美元币（USDC，Arc 上付手续费的钱），头顶浮着一道霓虹弧（Arc）；小 402 是一张会走路的 AI 代理人工牌（ERC-8004 身份），手里攥着 USDC（x402 付款）
let _uid = 0
const INK = '#2b2340'

/** U 老师：蓝色美元币（USDC）+ 头顶一道霓虹弧（Arc）。mood: idle | explain | happy | surprised */
export function coinSVG(size = 300, mood = 'idle') {
  const u = 'c' + (++_uid)
  let s = `<defs>
    <radialGradient id="${u}g" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#8cc2ff"/><stop offset=".5" stop-color="#3f8cf0"/><stop offset="1" stop-color="#2160c4"/></radialGradient>
    <linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3ad6ff"/><stop offset=".5" stop-color="#ffffff"/><stop offset="1" stop-color="#ff4fa3"/></linearGradient>
    <filter id="${u}f" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7"/></filter></defs>`
  const star = (x, y, r, o = 1) => `<path d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z" fill="#fff" opacity="${o}"/>`
  // 头顶的弧（Arc）
  const arc = `M22 66 A170 170 0 0 1 278 66`
  s += `<path d="${arc}" stroke="url(#${u}a)" stroke-width="16" fill="none" stroke-linecap="round" filter="url(#${u}f)" opacity=".8"/>`
  s += `<path d="${arc}" stroke="url(#${u}a)" stroke-width="9" fill="none" stroke-linecap="round"/>`
  s += star(22, 44, 9, .9) + star(286, 40, 7, .8) + star(292, 110, 5, .6)
  // 脚
  s += `<ellipse cx="122" cy="306" rx="18" ry="10" fill="#1b4fa8"/><ellipse cx="178" cy="306" rx="18" ry="10" fill="#1b4fa8"/>`
  // 手臂
  s += `<ellipse cx="34" cy="206" rx="15" ry="20" fill="#2a6ad6" transform="rotate(20 34 206)"/>`
  if (mood === 'explain') {
    s += `<line x1="262" y1="214" x2="300" y2="140" stroke="#c9935f" stroke-width="7" stroke-linecap="round"/><circle cx="301" cy="138" r="6" fill="#fff"/>`
    s += `<ellipse cx="264" cy="214" rx="15" ry="15" fill="#2a6ad6"/>`
  } else s += `<ellipse cx="266" cy="206" rx="15" ry="20" fill="#2a6ad6" transform="rotate(-20 266 206)"/>`
  // 币身：外圈 + 齿边 + 内面
  s += `<circle cx="150" cy="190" r="118" fill="#2a64c8"/>`
  s += `<circle cx="150" cy="190" r="111" fill="none" stroke="#9cc8ff" stroke-width="7" stroke-dasharray="3 6" opacity=".55"/>`
  s += `<circle cx="150" cy="190" r="100" fill="url(#${u}g)"/>`
  s += `<ellipse cx="108" cy="130" rx="34" ry="18" fill="#fff" opacity=".22" transform="rotate(-30 108 130)"/>`
  // $ 标记
  s += `<text x="150" y="144" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="40" fill="#fff" opacity=".95">$</text>`
  // 腮红
  s += `<ellipse cx="98" cy="222" rx="14" ry="8" fill="#ff8fb1" opacity=".75"/><ellipse cx="202" cy="222" rx="14" ry="8" fill="#ff8fb1" opacity=".75"/>`
  // 眼睛
  const eye = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="12" ry="16" fill="${INK}"/><circle cx="${x - 4}" cy="${y - 6}" r="5" fill="#fff"/><circle cx="${x + 4}" cy="${y + 6}" r="2.4" fill="#fff"/>`
  if (mood === 'happy') s += `<path d="M110 196 Q122 181 134 196" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M166 196 Q178 181 190 196" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/>`
  else if (mood === 'surprised') s += `<circle cx="122" cy="192" r="13" fill="${INK}"/><circle cx="118" cy="187" r="4.5" fill="#fff"/><circle cx="178" cy="192" r="13" fill="${INK}"/><circle cx="174" cy="187" r="4.5" fill="#fff"/>`
  else s += eye(122, 192) + eye(178, 192)
  // 圆眼镜
  s += `<circle cx="122" cy="192" r="22" fill="none" stroke="#ffe08a" stroke-width="3.5"/><circle cx="178" cy="192" r="22" fill="none" stroke="#ffe08a" stroke-width="3.5"/><path d="M144 190 Q150 185 156 190" stroke="#ffe08a" stroke-width="3.5" fill="none"/>`
  // 嘴
  if (mood === 'explain' || mood === 'happy') s += `<path d="M138 222 Q150 244 162 222 Z" fill="#7a2b44"/><path d="M143 230 Q150 237 157 230" fill="#ff8fa3"/>`
  else if (mood === 'surprised') s += `<ellipse cx="150" cy="230" rx="7" ry="9" fill="#7a2b44"/>`
  else s += `<path d="M139 223 Q150 234 161 223" stroke="${INK}" stroke-width="4.5" fill="none" stroke-linecap="round"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size * 360 / 310}" viewBox="0 -20 310 340" style="overflow:visible">${s}</svg>`
}

/** 小 402：会走路的 AI 代理人工牌（ERC-8004 身份）+ 手里一枚小 USDC（x402 付款）。mood: idle | confused | crash | happy */
export function botSVG(size = 220, mood = 'idle', language = 'en') {
  const u = 'k' + (++_uid)
  const C = '#5ef0e0', dead = mood === 'crash'
  let s = `<defs><linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dfe6f3"/></linearGradient>
    <linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dead ? '#9aa1ad' : '#3ad6ff'}"/><stop offset=".5" stop-color="${dead ? '#c4cad4' : '#b9f3ff'}"/><stop offset="1" stop-color="${dead ? '#9aa1ad' : '#ff4fa3'}"/></linearGradient>
    <filter id="${u}e"><feGaussianBlur stdDeviation="3"/></filter></defs>`
  const coin = (x, y) => `<circle cx="${x}" cy="${y}" r="17" fill="#2a64c8"/><circle cx="${x}" cy="${y}" r="13" fill="#4f95f5"/><text x="${x}" y="${y + 6}" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="17" fill="#fff">$</text>`
  let b = ''
  // 挂绳和夹子
  b += `<path d="M95 10 Q130 -14 165 10" stroke="#ff5d8a" stroke-width="9" fill="none" stroke-linecap="round"/>`
  b += `<rect x="112" y="12" width="36" height="34" rx="8" fill="#c4cfe2"/><rect x="121" y="20" width="18" height="10" rx="5" fill="#8d99ae"/>`
  // 脚
  b += `<ellipse cx="108" cy="308" rx="18" ry="10" fill="#c4cfe2"/><ellipse cx="152" cy="308" rx="18" ry="10" fill="#c4cfe2"/>`
  // 手：开心时举手挥币，其余时候右手攥着币
  if (mood === 'happy') {
    b += `<ellipse cx="26" cy="128" rx="14" ry="20" fill="url(#${u}w)" transform="rotate(-30 26 128)"/><ellipse cx="234" cy="128" rx="14" ry="20" fill="url(#${u}w)" transform="rotate(30 234 128)"/>` + coin(242, 104)
  } else {
    b += `<ellipse cx="36" cy="208" rx="14" ry="20" fill="url(#${u}w)" transform="rotate(20 36 208)"/><ellipse cx="224" cy="214" rx="14" ry="14" fill="url(#${u}w)"/>` + coin(236, 232)
  }
  // 工牌身体
  b += `<rect x="42" y="42" width="176" height="256" rx="34" fill="url(#${u}w)"/>`
  b += `<path d="M42 76 a34 34 0 0 1 34 -34 h108 a34 34 0 0 1 34 34 v14 h-176z" fill="url(#${u}a)"/>`
  b += `<rect x="110" y="56" width="40" height="10" rx="5" fill="#fff" opacity=".9"/>`
  // 屏幕脸
  b += `<rect x="62" y="104" width="136" height="104" rx="30" fill="#1d2444"/>`
  b += `<ellipse cx="102" cy="118" rx="26" ry="7" fill="#fff" opacity=".08"/>`
  const eye = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${C}" filter="url(#${u}e)" opacity=".6"/><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${C}"/><circle cx="${x - rx * .35}" cy="${y - ry * .4}" r="${Math.min(rx, ry) * .38}" fill="#fff"/>`
  const blush = `<ellipse cx="80" cy="190" rx="11" ry="6" fill="#ff8fb1" opacity=".8"/><ellipse cx="180" cy="190" rx="11" ry="6" fill="#ff8fb1" opacity=".8"/>`
  const line = (d) => `<path d="${d}" stroke="${C}" stroke-width="4" fill="none" stroke-linecap="round"/>`
  if (mood === 'idle') b += eye(107, 148, 11, 15) + eye(153, 148, 11, 15) + blush + line('M121 172 Q130 180 139 172')
  if (mood === 'confused') b += eye(106, 146, 14, 18) + eye(155, 152, 7, 8) + blush + line('M115 177 q5 -6 10 0 t10 0 t10 0')
  if (mood === 'happy') b += `<path d="M95 152 Q107 136 119 152" stroke="${C}" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M141 152 Q153 136 165 152" stroke="${C}" stroke-width="7" fill="none" stroke-linecap="round"/>` + blush + `<path d="M119 166 Q130 186 141 166 Z" fill="${C}"/>`
  if (dead) {
    const sp = (x, y) => `<path d="M${x} ${y} m0 -2 a2 2 0 1 1 -0.1 0 m0 -5 a8 8 0 1 1 -8 8 m-6 0 a14 14 0 1 1 14 14" stroke="${C}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`
    b += sp(107, 150) + sp(153, 150) + line('M112 182 q4 -5 8 0 t8 0 t8 0 t8 0')
  }
  // 证件信息
  b += `<text x="130" y="236" text-anchor="middle" font-family="Avenir Next Condensed, PingFang SC, sans-serif" font-weight="800" font-size="19" fill="#4a4558" letter-spacing="1">${language === 'zh' ? '智能代理' : 'AI AGENT'}</text>`
  b += `<rect x="94" y="248" width="72" height="30" rx="15" fill="${dead ? '#9aa1ad' : '#ff5d8a'}"/><text x="130" y="269" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="19" fill="#fff">#402</text>`
  b += `<rect x="62" y="250" width="24" height="20" rx="4" fill="#e2ac3f"/><path d="M62 260 h24 M74 250 v20" stroke="#b8862a" stroke-width="2"/>`
  let deco = ''
  if (mood === 'confused') deco += `<g transform="translate(232 30)"><circle r="22" fill="#ffd23f"/><text y="10" text-anchor="middle" font-family="Avenir Next, sans-serif" font-weight="800" font-size="30" fill="#2b2340">?</text></g>`
  if (dead) deco += `<g fill="#aab1bf"><circle cx="204" cy="34" r="13" opacity=".75"/><circle cx="222" cy="16" r="17" opacity=".6"/><circle cx="246" cy="0" r="19" opacity=".45"/><circle cx="186" cy="22" r="9" opacity=".55"/></g>`
  if (mood === 'happy') deco += `<g fill="#fff3b8"><path d="M18 40 l4 9 l9 4 l-9 4 l-4 9 l-4 -9 l-9 -4 l9 -4z"/><path d="M200 60 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3z"/></g>`
  const tilt = dead ? 'rotate(-7 130 180)' : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size * 340 / 260}" viewBox="0 -20 260 340" style="overflow:visible">${s}<g transform="${tilt}">${b}</g>${deco}</svg>`
}
