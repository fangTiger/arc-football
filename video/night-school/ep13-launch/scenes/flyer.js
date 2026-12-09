// 街边传单：谁都能印，标题随便写 → 新币名字只是发币人打的一行字 → 402：官方银行币？→ 问题就出在这儿
import { Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { flyer } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('flyer', root)
  sectionTitle(s, 'Flyers on a street corner', s.start + .2)
  const F = [['SUPER COIN', C.pink, 560, 400, -5], ['MOON 1000x', C.yellow, 820, 360, 4], ['TOTALLY REAL', C.cyan, 1080, 410, -2], ['BEST DOG', C.validator, 1340, 370, 6], ['GOLD BAR', C.cash, 700, 610, 3], ['TRUST ME', C.fire, 1200, 620, -4]]
  F.forEach(([t, c, x, y, r], i) => s.add(place(flyer(t, c, 210, r), x, y), s.word(0, 'flyers', -.2) + i * .25, { anim: 'pop' }))
  s.add(pill(960, 790, 'name = text the creator types', 'dark', [ic('tag', 30, C.yellow, 2.4)]), s.word(1, 'text', -.3), { out: s.cue(2, -.1), anim: 'pop' })
  const fake = place(flyer('OFFICIAL BANK COIN', C.usdc, 260, -2), 950, 610)
  s.add(fake, s.cue(2, .2), { anim: 'pop' })
  s.add(pill(960, 820, 'that’s exactly the problem', 'dark', [ic('ban', 30, C.pink, 2.4)]), s.word(3, 'problem', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(2, -.1), 1760, 930, { mood: 'happy', hop: true })
  B.key(s.cue(3, .2), 1760, 930, { mood: 'confused' })
  return { update: t => s.update(t) }
}
