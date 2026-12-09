// 小 402 的傻问题：急着用钱又不想卖比特币 → 老师：可以拿它做抵押借钱，在一家由代码经营的当铺
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'
import { coin, BTC } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  s.add(place(coin(200, 'cirBTC', BTC), 1000, 470), s.start + .2, { anim: 'pop' })
  s.add(place(h('div', { style: { padding: '16px 24px', background: '#fbfaf6', borderRadius: '8px', transform: 'rotate(4deg)', font: 'italic 700 32px var(--num)', color: C.pink, boxShadow: '0 8px 18px rgba(0,0,0,.3)' } }, 'BILL DUE'), 640, 400), s.start + .5, { anim: 'pop' })
  s.add(pill(1000, 680, 'don’t want to sell', 'ghost', [ic('ban', 28, '#4a4558', 2.4)]), s.cue(0, .8), { out: s.cue(1, -.1), anim: 'pop' })
  s.add(pill(1000, 680, 'borrow against it · a pawnshop run by code', 'dark', [ic('lock', 30, C.yellow, 2.4)]), s.word(1, 'pawnshop', -.3), { anim: 'pop' })
  B.key(s.start, 1400, 900, { mood: 'confused', dur: .9 })
  B.key(s.cue(0, .3), 1400, 900, { mood: 'confused', shake: true })
  B.key(s.word(1, 'borrow'), 1400, 900, { mood: 'happy', hop: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(1, -.6), 300, 930, { mood: 'explain', dur: .8 })
  return { update: t => s.update(t) }
}
