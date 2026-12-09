// 城里实拍（本分支本地构建，主网实时数据）：公寓楼，每个活跃智能账户一扇窗，操作亮灯、失败闪红；paymaster 代付飘出“有人请客”纸条；新账户开来搬家车
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep11-smart-accounts/apartments.mp4', s.cue(0, -.1), 1.15, '40% 50%')
  s.add(A.el, s.cue(0, -.1), { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night City', -.2), { anim: 'pop' })
  const tag = (i, text, icon, col, w, last) => s.add(pill(1300, 850, text, 'dark', [ic(icon, 30, col, 2.2)]), s.word(i, w, -.3), { out: last ? null : s.cue(i + 1, -.1), anim: 'pop' })
  tag(0, 'Apartments · 公寓楼', 'pin', C.pink, 'Apartments')
  tag(1, 'window = smart account', 'eye', C.yellow, 'window')
  tag(2, 'note = fees covered', 'coin', C.cash, 'note')
  tag(3, 'moving van = new account', 'bus', C.cyan, 'van', true)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
