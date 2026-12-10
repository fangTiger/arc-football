// 离谱真数据（主网，截至 12-10 的 24 小时）：约 290 笔交易首次初始化约 480 个新合约 → 新代理 68 个、已有代理升级 28 次 → 一天装修 28 次门面一个没变 → 所有权设立 25 次、移交 4 次
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET · 24 HOURS', 'dark'), s.word(0, 'real', -.2), { anim: 'pop' })
  s.add(dataBox(640, 400, 600, { n: '≈ 480', d: 'new contracts initialized', x: 'in ≈ 290 transactions · first-time (version 1)', s: 'Arc mainnet · 24 h to Dec 10, 2026' }), s.word(0, 'numbers', -.2))
  s.add(dataBox(1280, 400, 600, { n: '68 / 28', d: 'new proxies / upgrades', x: 'same address, new logic', s: 'Arc mainnet · 24 h to Dec 10, 2026' }), s.cue(2, -.1))
  s.add(pill(1280, 600, '28 renovations · 0 front doors changed', 'cyan', [ic('loop', 28, '#0f2b2a', 2.4)]), s.word(3, 'renovations', -.3), { anim: 'pop' })
  s.add(pill(960, 740, 'ownership: set up 25× · handed over 4×', 'dark', [ic('lock', 30, C.yellow, 2.4)]), s.cue(4, -.1), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.word(3, 'renovations'), 1730, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
