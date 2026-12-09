// 城里实拍（本分支本地构建，主网实时数据）：开发者工坊，上线 = 组装机器，升级 = 换零件，所有权 = 递交钥匙；固定说明
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep14-contracts/workshop.mp4', s.cue(0, -.1), 1.2, '35% 55%')
  s.add(A.el, s.cue(0, -.1), { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night', -.2), { anim: 'pop' })
  const tag = (i, text, icon, col, w, last) => s.add(pill(1300, 850, text, 'dark', [ic(icon, 30, col, 2.2)]), s.word(i, w, -.3), { out: last ? null : s.cue(i + 1, -.1), anim: 'pop' })
  tag(0, 'Dev Workshop · 开发者工坊', 'pin', C.pink, 'Dev')
  tag(1, 'launch = machine · upgrade = new part · key = ownership', 'wheel', C.yellow, 'launch')
  tag(2, 'on-chain events only · not a safety rating', 'eye', C.cyan, 'events', true)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
