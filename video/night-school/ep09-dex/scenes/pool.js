// 自助摊位 = 交易池：两筐货（USDC、cirBTC）放在一起 → 没人手动定价，按公式自动报价，每笔成交都推动价格
import { Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { stall } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('pool', root)
  sectionTitle(s, 'A stall that prices itself', s.start + .2)
  const st = place(stall(600), 900, 520)
  st.fill(.75, .75); st.tag.textContent = 'price: formula'
  s.add(st, s.cue(0, -.1), { anim: 'pop' })
  s.add(pill(1400, 380, 'stall = pool', 'cyan', [ic('bolt', 30, '#0f2b2a', 2.4)]), s.word(1, 'pool', -.3), { anim: 'pop' })
  s.add(pill(1400, 470, 'two coins, one pool', 'ghost'), s.word(1, 'Two', -.2), { anim: 'pop' })
  s.add(pill(1400, 600, 'no one sets the price by hand', 'dark', [ic('ban', 30, C.pink, 2.4)]), s.word(2, 'hand', -.3), { anim: 'pop' })
  s.add(pill(1400, 690, 'every trade moves the price', '', [ic('loop', 30, '#fff', 2.4)]), s.word(2, 'moves', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
