// 成交价不是报价：汇率牌上的价来自实际成交，不是报价，也不构成建议
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('price', root)
  sectionTitle(s, 'A real price', s.start + .2)
  const board = place(h('div', { style: { padding: '34px 60px', borderRadius: '22px', background: '#141a33', border: `4px solid ${C.yellow}`, textAlign: 'center', boxShadow: `0 0 40px rgba(255,210,63,.25)` } },
    h('div', { style: { font: 'italic 700 30px var(--num)', color: C.yellow, letterSpacing: '4px' } }, 'RATE BOARD'),
    h('div', { style: { font: '700 84px Menlo, monospace', color: '#f2efe6', marginTop: '10px' } }, '1 EURC = x.xxxx USDC'),
    h('div', { style: { font: 'italic 600 28px var(--num)', color: 'rgba(255,255,255,.55)', marginTop: '6px' } }, 'from the last settled trade')), 960, 460)
  s.add(board, s.cue(0, -.2), { anim: 'pop' })
  s.add(pill(760, 720, 'real trade', 'cyan', [ic('check', 30, '#0f2b2a', 3)]), s.word(0, 'real', -.2), { anim: 'pop' })
  s.add(pill(1160, 720, 'not a quote · not advice', '', [ic('ban', 30, '#fff', 2.4)]), s.word(0, 'quote', -.2), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
