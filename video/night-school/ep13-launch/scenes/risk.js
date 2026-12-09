// 风险提示：碰新币之前记住这些 → 谁都能发、名字证明不了 → 认合约地址 → 追踪的那枚筹码几乎都在发币人手里 → 价格大起大落，可能亏光
import { h, Scene } from '../../src/core.js'
import { card, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('risk', root)
  sectionTitle(s, 'Before you touch a new coin', s.start + .2)
  const c = (x, y, icon, col, text, at) => s.add(card(x, y, 560, 130, [h('div', { style: { display: 'flex', alignItems: 'center', gap: '20px', padding: '26px 30px' } }, ic(icon, 60, col, 2.4), h('div', { style: { font: 'italic 700 34px var(--num)', color: '#1d1a26' } }, text))], { tab: col }), at, { anim: 'up' })
  c(660, 330, 'users', C.pink, 'Anyone can launch it', s.word(1, 'Anyone', -.3))
  c(1260, 330, 'tag', C.yellow, 'The name proves nothing', s.word(1, 'name', -.3))
  c(660, 500, 'search', C.cyan, 'Check the address', s.word(2, 'address', -.4))
  c(1260, 500, 'coin', C.fire, 'Creator holds most', s.word(3, 'supply', -.5))
  c(960, 670, 'flame', C.fire, 'You could lose it all', s.word(4, 'lose', -.4))
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.word(4, 'lose'), 1760, 930, { mood: 'confused', shake: true })
  return { update: t => s.update(t) }
}
