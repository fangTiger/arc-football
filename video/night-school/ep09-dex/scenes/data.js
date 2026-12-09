// 离谱真数据（主网）：抽样每分钟约 135 笔成交、59 个池子（12-04）→ 最热池 cirBTC/USDC → 费率 0.01%（100 美元收 1 美分）
// → 402：每分钟 135 笔？→ 每小时新开约 16 个池子 → 流动性每分钟进出约 2 次（12-08）
import { Scene, countUp } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'mainnet', -.2), { anim: 'pop' })
  const Y = 450, W = 1060
  const o1 = s.cue(2, -.35), o2 = s.cue(5, -.35), o3 = s.cue(6, -.35)
  const b1 = dataBox(960, Y, W, { n: '0', d: 'trades per minute · across 59 pools', s: 'sample · Arc mainnet · Dec 4, 2026' })
  s.add(b1, s.cue(1, -.1), { out: o1 })
  const b2 = dataBox(960, Y, W, { n: 'cirBTC / USDC', d: 'busiest pool · fee 0.01%', x: '= 1 cent on a $100 trade', s: 'Arc mainnet · Dec 4, 2026' })
  s.add(b2, s.cue(2, .1), { out: o2 })
  const b3 = dataBox(960, Y, W, { n: '≈ 16 / hour', d: 'new pools', s: 'Arc mainnet · Dec 8, 2026' })
  s.add(b3, s.cue(5, .1), { out: o3 })
  const b4 = dataBox(960, Y, W, { n: '≈ 2 / min', d: 'liquidity in or out', s: 'Arc mainnet · Dec 8, 2026' })
  s.add(b4, s.cue(6, .1))
  const T1 = s.word(1, '135', -.2)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.cue(4, -.1), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.cue(5, .3), 1730, 930, { mood: 'idle' })
  return { update(t) { countUp(b1.nEl, 0, 135, t, T1, 1.2, v => '≈ ' + Math.round(v)); s.update(t) } }
}
