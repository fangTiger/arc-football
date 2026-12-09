// 小 402 的傻问题：拖着行李箱到桥头，伸手要领一张手牌（IOU）→ 老师：用 CCTP 什么都不用锁，手牌和锁都打叉
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'
import { suitcase, iou } from './vehicles.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const bag = place(h('div', { html: suitcase(260) }), 900, 760)
  s.add(bag, s.start + .3, { anim: 'pop' })
  const T1 = s.word(1, 'locks', -.2), T2 = s.word(1, 'IOU', -.3), TN = s.word(2, 'Nothing', -.2)
  const lock = place(h('div', {}, ic('lock', 120, C.yellow, 2.4)), 900, 560)
  s.add(lock, T1, { anim: 'pop' })
  const tag = place(h('div', { html: iou(240) }), 600, 470)
  s.add(tag, T2, { anim: 'pop' })
  s.add(place(h('div', {}, ic('cross', 170, C.pink, 3)), 900, 560), TN, { anim: 'pop' })
  s.add(place(h('div', {}, ic('cross', 200, C.pink, 3)), 600, 470), TN + .2, { anim: 'pop' })
  s.add(pill(760, 300, 'CCTP: no lock, no IOU', '', [ic('check', 30, '#fff', 3)]), s.word(2, 'locked', -.2), { anim: 'pop' })

  B.key(s.start, 1180, 900, { mood: 'happy', dur: .9 })
  B.key(s.cue(0, .3), 1180, 900, { mood: 'happy', hop: true })
  B.key(s.cue(1, -.1), 1180, 900, { mood: 'idle' })
  B.key(TN, 1180, 900, { mood: 'confused', shake: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(2, -.8), 330, 930, { mood: 'explain', dur: .9 })
  return { update(t) { if (t >= s.start - .1 && t <= s.end + .1) tag.dataset.tf = ` rotate(${(Math.sin(t * 3) * 6).toFixed(1)}deg)`; s.update(t) } }
}
