// 城里实拍（本分支本地构建，主网实时数据）：代理人事务所，每次登记、改资料、评价或验证 = 窗口前的一位访客；18 分钟里 9 次登记、9 次资料更新（2026-12-09）
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep07-erc8004/agents.mp4', s.cue(0, -.1), 1.25, '38% 60%')
  s.add(A.el, s.cue(0, -.1), { out: s.cue(2, -.3), anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night City', -.2), { out: s.cue(2, -.3), anim: 'pop' })
  s.add(pill(1300, 850, 'Agent Registry · 代理人事务所', 'dark', [ic('pin', 30, C.pink, 2.2)]), s.word(0, 'Registry', -.2), { out: s.cue(1, -.1), anim: 'pop' })
  s.add(pill(1300, 850, 'visitor at a window = one event', 'dark', [ic('users', 30, C.cyan, 2.2)]), s.word(1, 'window', -.3), { out: s.cue(2, -.3), anim: 'pop' })
  const b = dataBox(960, 470, 1000, { n: '18 min · 9 · 9', d: 'sign-ups · profile updates', s: 'Arc mainnet · Dec 9, 2026' })
  s.add(b, s.cue(2, .1))
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  B.key(s.word(2, 'sign-ups'), 1750, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
