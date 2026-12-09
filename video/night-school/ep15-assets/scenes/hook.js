// 小 402 的傻问题：比特币只能待在比特币链上？NFT 就是一张图？→ 老师：两个误会，一个一个来
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'
import { BTC } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  s.add(place(h('div', { style: { width: '180px', height: '180px', borderRadius: '50%', background: BTC, border: '9px solid rgba(255,255,255,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '700 90px var(--num)', color: '#fff' } }, '₿'), 720, 450), s.start + .2, { anim: 'pop' })
  s.add(place(h('div', { style: { width: '220px', height: '170px', border: '14px solid #c99a12', background: 'linear-gradient(135deg,#8f63d2,#3ad6ff)', boxShadow: '0 10px 24px rgba(0,0,0,.4)' } }), 1180, 450), s.start + .5, { anim: 'pop' })
  s.add(pill(720, 620, 'stuck on its own chain?', 'ghost'), s.word(0, 'Bitcoin chain', -.4), { anim: 'pop' })
  s.add(pill(1180, 620, 'just a picture?', 'ghost'), s.word(0, 'picture', -.4), { anim: 'pop' })
  s.add(pill(960, 760, 'two myths · one at a time', 'dark', [ic('list', 30, C.yellow, 2.4)]), s.word(1, 'myths', -.3), { anim: 'pop' })
  B.key(s.start, 1500, 900, { mood: 'confused', dur: .9 })
  B.key(s.cue(0, .4), 1500, 900, { mood: 'confused', shake: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(1, -.6), 300, 930, { mood: 'explain', dur: .8 })
  return { update: t => s.update(t) }
}
