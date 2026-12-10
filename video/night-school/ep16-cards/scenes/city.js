// 城里实拍（本分支本地构建，主网实时数据）：邮局，每笔付款是一封盖币种邮戳的信、投进邮袋；数据来自 Wirex 公开的合约、本项目与其无关联；不构成推荐
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep16-cards/post.mp4', s.cue(0, -.1), 1.2, '30% 50%')
  s.add(A.el, s.cue(0, -.1), { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night', -.2), { anim: 'pop' })
  const tag = (i, text, icon, col, w, last) => s.add(pill(1180, 850, text, 'dark', [ic(icon, 30, col, 2.2)]), s.word(i, w, -.3), { out: last ? null : s.cue(i + 1, -.1), anim: 'pop' })
  tag(0, 'Post Office · 邮局', 'pin', C.pink, 'Post')
  tag(1, 'letter = payment · stamp = currency', 'mail', C.yellow, 'letter')
  tag(2, 'data: Wirex public contracts · not affiliated', 'link', C.cyan, 'data')
  tag(3, 'not a recommendation', 'eye', C.cyan, 'recommendation', true)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
