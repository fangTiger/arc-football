// 离谱真数据（主网，2026-12-06）：Permit2 里链上每分钟约设 10 次授权（签名 permit 不计）→ USDC 直接授权约每分钟 1.6 次 → 钥匙一把接一把地配
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'mainnet', -.2), { anim: 'pop' })
  s.add(dataBox(640, 450, 620, { n: '≈ 10 / min', d: 'approvals set inside Permit2', x: 'on-chain Approval events · signed permits not counted', s: 'Arc mainnet · Dec 6, 2026' }), s.cue(1, -.1))
  s.add(dataBox(1280, 450, 620, { n: '≈ 1.6 / min', d: 'direct USDC approvals', s: 'Arc mainnet · Dec 6, 2026' }), s.cue(2, -.1))
  s.add(pill(960, 720, 'a lot of keys being cut', 'cyan', [ic('lock', 30, '#0f2b2a', 2.4)]), s.cue(3, -.1), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.cue(3, .1), 1730, 930, { mood: 'confused', shake: true })
  return { update: t => s.update(t) }
}
