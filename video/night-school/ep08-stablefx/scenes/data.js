// 离谱真数据（主网）：7 天约 1,100 笔，放进约 1,932 万 USDC、1,643 万 EURC（至 2026-11-19）→ EURC 一周转账 50,901 笔、约 2.11 亿，大多和 StableFX 无关
// → 402：柜台抽多少？→ 查到的链上手续费记录费用一栏都是零（2026-12-06），链上只能看到这么多
import { Scene, countUp } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'mainnet', -.2), { anim: 'pop' })
  const Y = 450, W = 1060
  const o1 = s.cue(3, -.35), o2 = s.cue(5, -.35)
  const b1 = dataBox(960, Y, W, { n: '0', d: 'StableFX trades in 7 days', x: 'in: 19.32M USDC + 16.43M EURC', s: 'Arc mainnet · 7 days to Nov 19, 2026' })
  s.add(b1, s.cue(1, -.1), { out: o1 })
  const b2 = dataBox(960, Y, W, { n: '50,901', d: 'EURC transfers in the same week · ≈ 211M EURC', x: 'mostly outside StableFX', s: 'Arc mainnet · 7 days to Nov 19, 2026' })
  s.add(b2, s.cue(3, .1), { out: o2 })
  const b3 = dataBox(960, Y, W, { n: '0', d: 'fee fields in the on-chain fee records we checked', x: 'that’s all the chain shows', s: 'Arc mainnet · Dec 6, 2026' })
  s.add(b3, s.cue(5, .1))
  const T1 = s.word(1, '1,100', -.2)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.cue(4, -.1), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.cue(5, .3), 1730, 930, { mood: 'idle' })
  return { update(t) { countUp(b1.nEl, 0, 1100, t, T1, 1.2, v => '≈ ' + Math.round(v).toLocaleString('en-US')); s.update(t) } }
}
