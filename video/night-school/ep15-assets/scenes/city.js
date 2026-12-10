// 城里实拍（本分支本地构建，主网实时数据）：金店（铸造码金条、销毁熔金条、成交推金价）→ 画廊（其他 NFT 挂新画，画是本地生成的）；不构成投资建议
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'
import { BTC } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const SW = s.cue(2, -.2)
  const G = cityFrame('assets/ep15-assets/gold.mp4', s.cue(0, -.1), 1.2, '45% 40%')
  s.add(G.el, s.cue(0, -.1), { out: SW, anim: 'fade' })
  const A = cityFrame('assets/ep15-assets/gallery.mp4', SW, 1.15, '35% 55%')
  s.add(A.el, SW, { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night', -.2), { anim: 'pop' })
  const tag = (i, text, icon, col, w, last) => s.add(pill(1180, 850, text, 'dark', [ic(icon, 30, col, 2.2)]), s.word(i, w, -.3), { out: last ? null : s.cue(i + 1, -.1), anim: 'pop' })
  tag(0, 'Gold Counter · 金店', 'pin', BTC, 'Gold')
  tag(1, 'mint = bar stacked · burn = bar melted', 'stamp', C.yellow, 'mint')
  tag(2, 'Gallery · 链上画廊', 'pin', C.validator, 'Gallery')
  tag(3, 'paintings drawn locally · not investment advice', 'eye', C.cyan, 'paints', true)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
