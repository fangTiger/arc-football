// 城里实拍（本分支本地构建，主网实时数据）：造币厂，冲压 = 铸造、熔炉 = 销毁、传送带按原因分拣（跨链桥 / 金库 / 其他）
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep03-usdc-mint-burn/mint.mp4', s.cue(0, -.1), 1.3, '32% 62%')
  s.add(A.el, s.cue(0, -.1), { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night City', -.2), { anim: 'pop' })
  s.add(pill(1300, 850, 'Mint · 造币厂', 'dark', [ic('coin', 30, C.usdc, 2.2)]), s.word(0, 'Mint', -.2), { out: s.cue(1, -.1), anim: 'pop' })
  s.add(pill(1300, 850, 'press = mint', 'dark', [ic('coin', 30, C.usdc, 2.2)]), s.word(1, 'press', -.2), { out: s.cue(2, -.1), anim: 'pop' })
  s.add(pill(1300, 850, 'furnace = burn', 'dark', [ic('flame', 30, C.fire, 2.2)]), s.word(2, 'furnace', -.2), { out: s.cue(3, -.1), anim: 'pop' })
  s.add(pill(960, 850, 'belts: bridge · vault · other', 'cyan', [ic('list', 30, '#0f2b2a', 2.6)]), s.word(3, 'belts', -.2), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  B.key(s.word(1, 'fly'), 1750, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
