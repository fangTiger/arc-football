// 城里实拍（本分支本地构建，主网实时数据）：夜间汇兑所，交易在这里走完四步（录单、Taker 交付、Maker 交付、结算），汇率牌显示最近一次实际成交价
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep08-stablefx/fx.mp4', s.cue(0, -.1), 1.3, '22% 72%')
  s.add(A.el, s.cue(0, -.1), { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night City', -.2), { anim: 'pop' })
  s.add(pill(1300, 850, 'Night Exchange · 汇兑所', 'dark', [ic('pin', 30, C.pink, 2.2)]), s.word(0, 'Exchange', -.2), { out: s.cue(1, -.1), anim: 'pop' })
  s.add(pill(1300, 850, 'four counters = four steps', 'dark', [ic('list', 30, C.cyan, 2.2)]), s.word(1, 'four', -.2), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
