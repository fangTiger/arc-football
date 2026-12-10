// 离谱真数据（主网，2026-12-10）：cirBTC 一小时约每分钟 51 条转账记录（含池子成交和中转）→ 两小时铸 234 个 NFT：身份 60、头寸 42 → 剩下约每分钟一个，大部分出自同一个系列
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'real', -.2), { anim: 'pop' })
  s.add(dataBox(640, 420, 600, { n: '≈ 51 / min', d: 'cirBTC transfer records', x: 'incl. pool trades & routing hops', s: 'Arc mainnet · 1 h on Dec 10, 2026' }), s.word(0, 'numbers', -.2))
  s.add(dataBox(1280, 420, 600, { n: '234', d: 'NFTs minted in 2 hours', x: '60 agent IDs · 42 pool positions · 132 other', s: 'Arc mainnet · Dec 10, 2026' }), s.cue(2, -.1))
  s.add(pill(1280, 640, 'other ≈ 1 / min · one collection made most', 'cyan', [ic('hash', 28, '#0f2b2a', 2.4)]), s.cue(4, -.1), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.word(3, 'agent'), 1730, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
