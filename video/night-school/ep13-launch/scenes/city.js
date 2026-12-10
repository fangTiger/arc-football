// 城里实拍（本分支本地构建，主网实时数据）：meme 发射台，新币是带名牌的火箭；还在交易的发光悬停，没人交易的落回架上；固定说明
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep13-launch/launchpad.mp4', s.cue(0, -.1), 1.25, '35% 45%')
  s.add(A.el, s.cue(0, -.1), { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night', -.2), { anim: 'pop' })
  const tag = (i, text, icon, col, w, last) => s.add(pill(1180, 850, text, 'dark', [ic(icon, 30, col, 2.2)]), s.word(i, w, -.3), { out: last ? null : s.cue(i + 1, -.1), anim: 'pop' })
  tag(0, 'Meme Launchpad · meme 发射台', 'pin', C.pink, 'Meme')
  tag(1, 'rocket = new coin · glow = still trading', 'bolt', C.yellow, 'rocket')
  tag(2, 'names set by creators · not investment advice', 'eye', C.cyan, 'Names', true)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
