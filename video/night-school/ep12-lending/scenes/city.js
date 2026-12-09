// 城里实拍（本分支本地构建，主网实时数据）：借贷行，每个市场一个柜台；清算时警示灯亮；底部固定声明“只展示链上数据，不构成借贷建议”
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep12-lending/lending.mp4', s.cue(0, -.1), 1.2, '35% 50%')
  s.add(A.el, s.cue(0, -.1), { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night', -.2), { anim: 'pop' })
  const tag = (i, text, icon, col, w, last) => s.add(pill(1300, 850, text, 'dark', [ic(icon, 30, col, 2.2)]), s.word(i, w, -.3), { out: last ? null : s.cue(i + 1, -.1), anim: 'pop' })
  tag(0, 'Lending Hall · 借贷行', 'pin', C.pink, 'Lending')
  tag(1, 'one counter per market', 'users', C.yellow, 'counter')
  tag(2, 'liquidation = alarm', 'bell', C.fire, 'alarm')
  tag(3, 'on-chain data only · not lending advice', 'eye', C.cyan, 'data', true)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
