// 提货单能干活：市场价体现在池子成交里（第 9 课摊位）→ 能锁进去当抵押物（第 12 课当铺）
import { h, Scene, place } from '../../src/core.js'
import { card, ic, C, sectionTitle } from '../../src/ui.js'
import { claimTicket } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('use', root)
  sectionTitle(s, 'The ticket goes to work', s.start + .2)
  s.add(place(claimTicket(240), 960, 300), s.cue(0, -.1), { anim: 'pop' })
  const c = (x, icon, col, title, sub, at) => s.add(card(x, 600, 480, 260, [h('div', { style: { padding: '30px', textAlign: 'center' } }, ic(icon, 76, col, 2.2),
    h('div.chalk', { style: { fontSize: '40px', color: col, marginTop: '10px' } }, title), h('div', { style: { font: 'italic 700 26px var(--num)', color: '#6b6577', marginTop: '8px' } }, sub))], { tab: col }), at, { anim: 'up' })
  c(700, 'tag', C.yellow, 'Market price', 'shows up in pool trades · lesson 9', s.word(1, 'market price', -.3))
  c(1220, 'lock', C.cyan, 'Collateral', 'the pawnshop · lesson 12', s.word(2, 'collateral', -.3))
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
