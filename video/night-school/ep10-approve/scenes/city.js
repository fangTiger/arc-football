// 城里实拍（本分支本地构建，主网实时数据）：钥匙铺，每次 USDC、EURC 或 Permit2 授权磨一把钥匙挂上墙；无限额度发红光，撤销进回收桶，Permit2 钥匙带沙漏
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep10-approve/keys.mp4', s.cue(0, -.1), 1.2, '50% 40%')
  s.add(A.el, s.cue(0, -.1), { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night City', -.2), { anim: 'pop' })
  s.add(pill(1300, 850, 'Key Cutter · 钥匙铺', 'dark', [ic('pin', 30, C.pink, 2.2)]), s.word(0, 'Key', -.2), { out: s.cue(1, -.1), anim: 'pop' })
  s.add(pill(1300, 850, 'approval = a key on the wall', 'dark', [ic('lock', 30, C.yellow, 2.2)]), s.word(1, 'cuts', -.3), { out: s.cue(2, -.1), anim: 'pop' })
  s.add(pill(1300, 850, 'red = unlimited · bin = revoked', 'dark', [ic('flame', 30, C.fire, 2.2)]), s.word(2, 'red', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
