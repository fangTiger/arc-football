// 小 402 的傻问题：空荡荡的交易台，没有交易员 → 老师：机器可以，欢迎来到夜市（自助摊位亮灯）
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'
import { stall } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const desk = place(h('div', { style: { width: '520px', height: '150px', borderRadius: '16px', background: '#2a3266', border: '4px solid #6f7aa8', display: 'flex', alignItems: 'center', justifyContent: 'center', font: 'italic 700 40px var(--num)', color: 'rgba(255,255,255,.4)' } }, 'TRADING DESK · empty'), 760, 560)
  s.add(desk, s.start + .2, { out: s.cue(1, -.2), anim: 'fade' })
  const st = place(stall(520), 900, 500)
  st.fill(1, 1); st.tag.textContent = 'self-serve'
  s.add(st, s.word(1, 'machine', -.3), { anim: 'pop' })
  s.add(pill(900, 820, 'Night Bazaar · 夜市', 'dark', [ic('pin', 30, C.pink, 2.4)]), s.word(1, 'night', -.2), { anim: 'pop' })
  B.key(s.start, 1400, 900, { mood: 'confused', dur: .9 })
  B.key(s.cue(0, .3), 1400, 900, { mood: 'confused', shake: true })
  B.key(s.word(1, 'market'), 1500, 900, { mood: 'happy', hop: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(1, -.6), 200, 930, { mood: 'explain' })
  return { update: t => s.update(t) }
}
