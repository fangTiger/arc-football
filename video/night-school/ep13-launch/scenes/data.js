// 离谱真数据（主网，12-08 至 12-10）：两天约 770 枚新币 → 约每小时 16 枚，每个 4 小时段都有 → 有一枚叫 United States Dollar Coin 2 → 和真 USDC 毫无关系（不出现其地址、代号、价格）
import { Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'
import { flyer } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'real', -.2), { anim: 'pop' })
  s.add(dataBox(640, 420, 620, { n: '≈ 770', d: 'new coins in 48 hours · one launch contract', x: '≈ 16 / hour · every 4-hour stretch had new ones', s: 'Arc mainnet · Dec 8–10, 2026' }), s.word(0, 'numbers', -.2))
  s.add(place(flyer('United States Dollar Coin 2', C.usdc, 300, -3), 1300, 470), s.word(3, 'named', -.3), { anim: 'pop' })
  s.add(pill(1300, 650, 'NOT USDC', 'dark', [ic('stamp', 34, C.pink, 2.6)]), s.cue(4, -.1), { anim: 'pop' })
  s.add(pill(1300, 750, 'name seen · Arc mainnet · Dec 10, 2026', 'ghost'), s.cue(4, .2), { anim: 'fade' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(3, .3), 1760, 930, { mood: 'confused', shake: true })
  return { update: t => s.update(t) }
}
