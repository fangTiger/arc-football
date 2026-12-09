// 一句话 + 比喻：CCTP = Circle 跨链转账协议；很多桥锁币发包装币（寄存行李领手牌 = 欠条）；CCTP 这头注销、那头新发，到账原生 USDC
import { h, Scene, place } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'
import { iou } from './vehicles.js'

export function build(root, { U, B }) {
  const s = new Scene('intro', root)
  sectionTitle(s, 'What is CCTP?', s.start + .2)
  const name = card(960, 300, 1000, 150, [h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '30px' } },
    h('div.chalk', { style: { fontSize: '76px', color: '#2160c4' } }, 'CCTP'), h('div.big', { style: { fontSize: '36px', color: '#1d1a26', marginTop: 0 } }, 'Circle’s Cross-Chain Transfer Protocol'))], { tab: C.arcCyan })
  s.add(name, s.cue(0, -.1), { anim: 'pop' })
  const row = (icon, col, text) => h('div.row', { style: { font: 'italic 700 34px var(--num)', margin: '14px 0', color: '#1d1a26' } }, ic(icon, 40, col, 2.4), text)
  const l1 = row('lock', C.grey, 'lock your coins'), l2 = row('tag', C.grey, 'get a wrapped copy')
  const L = card(620, 640, 600, 330, [h('div', { style: { padding: '28px 36px' } }, h('div.lab', {}, 'MANY BRIDGES'), l1, l2, h('div', { html: iou(150), style: { marginTop: '4px' } }))], { tab: C.grey })
  const r1 = row('flame', C.fire, 'cancel it here'), r2 = row('coin', C.usdc, 'issue it fresh over there')
  const R = card(1300, 640, 600, 330, [h('div', { style: { padding: '28px 36px' } }, h('div.lab', {}, 'CCTP'), r1, r2)], { tab: C.usdc })
  s.add(L, s.word(1, 'bridges', -.2), { anim: 'left' })
  s.fx(l1, s.word(1, 'lock', -.2), { anim: 'left' })
  s.fx(l2, s.word(1, 'wrapped', -.2), { anim: 'left' })
  s.add(pill(620, 418, 'like a claim ticket = an IOU', 'ghost'), s.word(2, 'claim', -.2), { anim: 'pop' })
  s.add(R, s.word(3, 'differently', -.3), { anim: 'right' })
  s.fx(r1, s.word(3, 'cancels', -.2), { anim: 'left' })
  s.fx(r2, s.word(3, 'fresh', -.3), { anim: 'left' })
  s.add(place(h('div', {}, ic('cross', 200, C.pink, 2.6)), 620, 640), s.word(4, 'No wrapped', -.1), { anim: 'pop' })
  s.add(pill(1300, 860, 'what arrives: native USDC', 'cyan', [ic('check', 30, '#0f2b2a', 3)]), s.word(4, 'native', -.2), { anim: 'pop' })

  U.key(s.cue(0, -.4), 200, 930, { mood: 'explain' })
  B.key(s.cue(0, -.4), 1780, 930, { mood: 'idle' })
  B.key(s.word(4, 'native'), 1780, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
