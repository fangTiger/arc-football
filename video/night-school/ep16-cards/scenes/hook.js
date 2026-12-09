// 小 402 的傻问题：链上支付离日常还远？→ 老师：比你想的近，此刻就有一笔刷卡正记录在 Arc 上
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'
import { bankCard } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  s.add(place(h('div', { style: { font: '700 150px var(--num)', color: C.yellow } }, '☕'), 760, 440), s.start + .2, { anim: 'pop' })
  s.add(place(bankCard(300), 1160, 440), s.start + .4, { anim: 'pop' })
  s.add(pill(960, 640, 'far from everyday life?', 'ghost'), s.cue(0, .5), { out: s.cue(1, -.1), anim: 'pop' })
  s.add(pill(960, 640, 'a card tap, recorded on Arc · right now', 'dark', [ic('bolt', 30, C.cyan, 2.4)]), s.word(1, 'card tap', -.3), { anim: 'pop' })
  B.key(s.start, 1500, 900, { mood: 'confused', dur: .9 })
  B.key(s.cue(0, .3), 1500, 900, { mood: 'confused', shake: true })
  B.key(s.word(1, 'right now'), 1500, 900, { mood: 'happy', hop: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(1, -.6), 300, 930, { mood: 'explain', dur: .8 })
  return { update: t => s.update(t) }
}
