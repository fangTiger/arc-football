// 离谱真数据（主网，2026-11-19）：累计约 42.7 万登记 → 其中约 41 万在两周里冒出来（平均每天约 2.9 万）→ 抽查所有者余额为零
// → 402：办了工牌却从没上过班？→ 一墙工牌、几乎没人 → 评价每周约 2,800、验证统计期内为零 → 登记不代表真在干活 → 先看是谁在评价
import { h, Scene, place, countUp } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'
import { badgeCard } from './badge-art.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'mainnet', -.2), { anim: 'pop' })
  const Y = 440, W = 1060
  const o1 = s.cue(2, -.35), o2 = s.cue(4, -.35), o3 = s.cue(6, -.35), o4 = s.cue(8, -.35)
  const b1 = dataBox(960, Y, W, { n: '0', d: 'agents registered', s: 'Arc mainnet · Nov 19, 2026' })
  s.add(b1, s.cue(1, -.1), { out: o1 })
  const b2 = dataBox(960, Y, W, { n: '≈ 410,000', d: 'in two weeks · Oct 28 – Nov 11, 2026', x: '≈ 29,000 a day on average (calculated)', s: 'Arc mainnet' })
  s.add(b2, s.cue(2, .1), { out: o2 })
  const b3 = dataBox(960, Y, W, { n: '0 USDC', d: 'balance of every owner in our sample, when checked', s: 'Arc mainnet · Nov 19, 2026' })
  s.add(b3, s.cue(4, .1), { out: o3 })
  // 一墙工牌，几乎没人
  const wall = place(h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(8, 110px)', gap: '18px' } },
    ...Array.from({ length: 16 }, (_, i) => badgeCard(110, { id: '#' + (500000 + i * 37), name: 'AGENT', col: [C.cyan, C.pink, C.yellow, C.validator][i % 4], dim: true }))), 960, 460)
  s.add(wall, s.cue(6, -.1), { out: o4, anim: 'fade' })
  const b4 = dataBox(960, Y, W, { n: '≈ 2,800 / week', d: 'reviews · validations: 0 in our window', s: 'Arc mainnet · Nov 19, 2026' })
  s.add(b4, s.cue(7, .1), { out: o4 })
  s.add(pill(960, 440, 'registered ≠ really running', 'dark', [ic('ban', 32, C.pink, 2.4)]), s.cue(8, -.1), { anim: 'pop' })
  s.add(pill(960, 560, 'check who’s reviewing, not just the badge', 'cyan', [ic('search', 30, '#0f2b2a', 2.4)]), s.word(9, 'reviewing', -.3), { anim: 'pop' })
  const T1 = s.word(1, '427,000', -.2)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.cue(2, .2), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.cue(5, -.1), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.cue(6), 1730, 930, { mood: 'idle' })
  return { update(t) { countUp(b1.nEl, 0, 427000, t, T1, 1.2, v => '≈ ' + Math.round(v).toLocaleString('en-US')); s.update(t) } }
}
