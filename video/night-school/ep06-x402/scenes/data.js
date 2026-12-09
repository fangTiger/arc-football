// 离谱真数据（2026-11-19）：每天约 3,400 笔“签名、代发”式付款、约 150 个付款人 → 中位数 0.006 USDC → 402 的笑话价 → 抽样 30 笔约 5 个代发方
import { Scene, countUp } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'mainnet', -.2), { anim: 'pop' })
  const Y = 470, W = 1060
  const o1 = s.cue(2, -.35), o2 = s.cue(5, -.35)
  const b1 = dataBox(960, Y, W, { n: '0', d: 'sign-and-relay USDC payments per day · ≈ 150 payers', x: 'EIP-3009, settled one by one · batched payments not counted', s: 'Arc mainnet · Nov 19, 2026' })
  s.add(b1, s.cue(1, -.1), { out: o1 })
  const b2 = dataBox(960, Y, W, { n: '0.006 USDC', d: 'median payment · not even a cent', s: 'Arc mainnet · Nov 19, 2026' })
  s.add(b2, s.cue(2, .1), { out: o2 })
  s.add(pill(960, 780, '402’s joke price, remember?', 'cyan'), s.cue(3, .1), { out: o2, anim: 'pop' })
  const b3 = dataBox(960, Y, W, { n: '30 → ≈ 5', d: 'in a 30-payment sample, about 5 senders put them on-chain', s: 'Arc mainnet · Nov 19, 2026' })
  s.add(b3, s.cue(5, .1))
  const T1 = s.word(1, '3,400', -.2)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.cue(3, -.1), 1730, 930, { mood: 'happy', hop: true })
  B.key(s.cue(4, .1), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.cue(5), 1730, 930, { mood: 'idle' })
  return { update(t) { countUp(b1.nEl, 0, 3400, t, T1, 1.2, v => '≈ ' + Math.round(v).toLocaleString('en-US')); s.update(t) } }
}
