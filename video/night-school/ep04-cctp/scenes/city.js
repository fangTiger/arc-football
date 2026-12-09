// 城里实拍（本分支本地构建，主网实时数据）：跨链桥，标准档货车、快速档跑车、最忙的几条链各一条车道、运钞车 = Gateway
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep04-cctp/bridge.mp4', s.cue(0, -.1), 1.15, '45% 70%')
  s.add(A.el, s.cue(0, -.1), { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night City', -.2), { anim: 'pop' })
  const tag = (i, text, icon, col, w) => s.add(pill(1300, 850, text, 'dark', [ic(icon, 30, col, 2.2)]), s.word(i, w, -.2), { out: s.cue(i + 1, -.1), anim: 'pop' })
  tag(0, 'Bridge · 跨链桥', 'link', C.arcCyan, 'Bridge')
  tag(1, 'trucks = Standard', 'road', '#8f9bb3', 'trucks')
  tag(2, 'sports cars = Fast', 'bolt', C.pink, 'sports')
  tag(3, 'busiest chains get a lane', 'road', C.cyan, 'busiest')
  s.add(pill(1300, 850, 'armored vans = Gateway', 'dark', [ic('shield', 30, C.yellow, 2.2)]), s.word(4, 'vans', -.2), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  B.key(s.word(2, 'zip'), 1750, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
