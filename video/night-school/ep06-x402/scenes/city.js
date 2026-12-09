// 城里实拍（本分支本地构建，主网实时数据）：售货机巷，每笔付款 = 顾客站在机器前、跑腿员替他投币；最忙的卖家各有一台；看不出付款方是人、脚本还是 AI
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep06-x402/vending.mp4', s.cue(0, -.1), 1.2, '55% 62%')
  s.add(A.el, s.cue(0, -.1), { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night City', -.2), { anim: 'pop' })
  const tag = (i, text, icon, col, w, last) => s.add(pill(1300, 850, text, 'dark', [ic(icon, 30, col, 2.2)]), s.word(i, w, -.2), { out: last ? null : s.cue(i + 1, -.1), anim: 'pop' })
  tag(0, 'Vending Alley · 售货机巷', 'pin', C.pink, 'Vending')
  tag(1, 'runner = facilitator', 'coin', C.yellow, 'runner')
  tag(2, 'busiest sellers get a machine', 'list', C.cyan, 'busiest')
  tag(3, 'person? script? AI? can’t tell', 'eye', C.grey, 'tell', true)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  B.key(s.word(3, 'AI'), 1750, 930, { mood: 'confused', shake: true })
  return { update: t => s.update(t) }
}
