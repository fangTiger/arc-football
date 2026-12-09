// 城里实拍（本分支本地构建，主网实时数据）：夜市（每笔成交一颗火花）→ 流动性码头（货箱进出）→ 交易所（最热交易对上大屏）
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const t1 = s.cue(1, -.3), t2 = s.cue(3, -.3)
  const A = cityFrame('assets/ep09-dex/bazaar.mp4', s.cue(0, -.1), 1.3, '30% 72%')
  s.add(A.el, s.cue(0, -.1), { out: t1, anim: 'fade' })
  const Bf = cityFrame('assets/ep09-dex/dock.mp4', t1, 1.35, '50% 62%')
  s.add(Bf.el, t1, { out: t2, anim: 'fade' })
  const Cf = cityFrame('assets/ep09-dex/exchange.mp4', t2, 1.3, '45% 55%')
  s.add(Cf.el, t2, { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night City', -.2), { anim: 'pop' })
  s.add(pill(1300, 850, 'Night Bazaar · spark = trade', 'dark', [ic('bolt', 30, C.yellow, 2.2)]), s.word(0, 'spark', -.3), { out: t1, anim: 'pop' })
  s.add(pill(1300, 850, 'Liquidity Dock · crate = liquidity', 'dark', [ic('arrowIn', 30, C.cyan, 2.2)]), s.word(1, 'crates', -.3), { out: t2, anim: 'pop' })
  s.add(pill(1300, 850, 'Exchange · busiest pairs', 'dark', [ic('list', 30, C.pink, 2.2)]), s.word(3, 'busiest', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
