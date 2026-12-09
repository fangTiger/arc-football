// 读快递单（下）：邮费 = 手续费（USDC 付）→ 内容栏 = 事件日志（Transfer：谁给谁转了多少）→ 不夜城的画面都来自链上数据
import { h, Scene, svgLayer, prog, clamp } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { labelCard } from './label-card.js'

export function build(root, { U, B }) {
  const s = new Scene('logs', root)
  sectionTitle(s, 'Fee and contents', s.start + .2)
  const L = labelCard(890, 520, ['from', 'to', 'hash', 'block'])
  const O = s.cue(3, -.3)
  s.add(L.el, s.start + .1, { out: O, anim: 'fade' })
  const R = L.rows
  for (const k of ['from', 'to', 'hash', 'block']) s.fx(R[k], s.start + .1, { anim: 'fade' })
  s.fx(R.fee, s.word(0, 'postage', -.3), { anim: 'left' })
  s.fx(L.tag('fee', 'postage'), s.word(0, 'postage', -.1), { anim: 'pop' })
  s.add(pill(1620, 560, 'fee in USDC', '', [ic('coin', 30, '#fff', 2.4)]), s.word(0, 'USDC', -.2), { out: s.cue(1, -.1), anim: 'pop' })
  s.fx(R.contents, s.word(1, 'contents', -.3), { anim: 'left' })
  s.add(pill(960, 868, 'event log: Transfer  ·  who → whom  ·  how much', 'cyan', [ic('list', 30, '#0f2b2a', 2.6)]), s.word(2, 'Transfer', -.2), { out: O, anim: 'pop' })

  // 不夜城剪影：窗户随时间逐个亮起
  const blds = [[160, 300, 140], [320, 220, 120], [460, 340, 150], [630, 180, 110], [760, 280, 170], [950, 140, 130], [1100, 260, 150], [1270, 200, 120], [1410, 320, 140], [1570, 240, 160]]
  let svg = ''
  const wins = []
  blds.forEach(([x, hh, w], i) => {
    svg += `<rect x="${x}" y="${560 - hh}" width="${w}" height="${hh}" fill="#232b52" stroke="#3a4680" stroke-width="2"/>`
    for (let r = 0; r < Math.floor(hh / 46); r++) for (let c = 0; c < Math.floor(w / 40); c++) wins.push(`<rect class="w" x="${x + 14 + c * 40}" y="${560 - hh + 18 + r * 46}" width="18" height="22" rx="2" fill="${['#ffd23f', '#3ef2e0', '#ff4fa3', '#4f95f5'][(i + r + c) % 4]}" opacity="0"/>`)
  })
  const city = svgLayer(1920, 600, svg + wins.join('') + `<rect x="0" y="558" width="1920" height="6" fill="#3ad6ff" opacity=".6"/>`)
  city.style.top = '240px'
  const TC = s.cue(3, -.15)
  s.add(city, TC, { anim: 'fade' })
  s.add(pill(960, 230, 'drawn from on-chain data', '', [ic('bolt', 30, '#fff', 2.4)]), s.word(3, 'on-chain', -.2), { anim: 'pop' })
  const ws = [...city.querySelectorAll('.w')]
  const order = ws.map((_, i) => (i * 7919) % ws.length)

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.word(0, 'USDC'), 1730, 930, { mood: 'happy', hop: true })
  B.key(s.cue(3), 1730, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      if (!s.update(t)) return
      const n = Math.floor(clamp((t - TC) / 2.2) * ws.length)
      ws.forEach((w, i) => w.setAttribute('opacity', order[i] < n ? (.75 + .25 * Math.sin(t * 3 + i)).toFixed(2) : 0))
    },
  }
}
