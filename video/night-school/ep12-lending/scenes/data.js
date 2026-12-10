// 离谱真数据（主网，2026-12-09，约 2 小时）：3 个市场都借出 USDC → cirBTC 市场存约 1.94 亿借约 7,000 万，三分之一借出 → syrupUSDC（另一家公司发的生息代币）九成借出 → 每小时约 15 次操作
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET · ~2 HOURS', 'dark'), s.word(0, 'mainnet', -.2), { anim: 'pop' })
  s.add(pill(960, 250, '3 markets · all lend USDC', '', [ic('coin', 28, '#fff', 2.4)]), s.word(1, 'three', -.3), { anim: 'pop' })
  s.add(dataBox(540, 480, 520, { n: '≈ 194M', d: 'USDC deposited · cirBTC market', x: '≈ 69.66M borrowed · 36% utilization · liquidation line 86%', s: 'Arc mainnet · Dec 9, 2026' }), s.cue(2, -.1))
  s.add(dataBox(1100, 480, 520, { n: '90%', d: 'utilization · syrupUSDC market', x: 'yield token from another company, not Circle · liquidation line 91.5%', s: 'Arc mainnet · Dec 9, 2026' }), s.cue(4, -.1))
  s.add(pill(1100, 760, 'money is tight', 'dark', [ic('flame', 30, C.fire, 2.4)]), s.word(5, 'tight', -.3), { anim: 'pop' })
  s.add(pill(820, 860, '≈ 15 moves / hour · interest accruals not counted', 'ghost', [ic('clock', 28, '#4a4558', 2.4)]), s.cue(6, -.1), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.word(5, 'tight'), 1730, 930, { mood: 'confused', shake: true })
  return { update: t => s.update(t) }
}
