// 离谱真数据：CCTP + Gateway 合计进出约 3 笔/分钟（2026-12-06）→ 402：Gate……啥？→ 下节课讲
import { Scene, countUp } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'mainnet', -.2), { anim: 'pop' })
  const b = dataBox(960, 470, 1000, { n: '0', d: 'CCTP + Gateway transfers, in and out of Arc', s: 'Arc mainnet · Dec 6, 2026' })
  s.add(b, s.cue(1, -.1))
  s.add(pill(960, 780, 'NEXT CLASS: Gateway', '', [ic('bell', 30, '#fff', 2.4)]), s.word(3, 'next', -.2), { anim: 'pop' })
  const T = s.word(1, 'three', -.3)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.cue(2, -.1), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.word(3, 'next'), 1730, 930, { mood: 'happy', hop: true })
  return { update(t) { countUp(b.nEl, 0, 3, t, T, 1, v => '≈ ' + Math.round(v) + ' / min'); s.update(t) } }
}
