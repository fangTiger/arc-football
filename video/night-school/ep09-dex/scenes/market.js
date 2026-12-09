// 行情：把所有池子的成交加起来 → 价格、涨跌、成交额（以 USDC 或 EURC 计价）→ 新池不断上线，像夜里不断支起的新摊位
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { stall } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('market', root)
  sectionTitle(s, 'From trades to a market', s.start + .2)
  const minis = [420, 700, 980].map((x, i) => { const m = place(stall(220), x, 330); m.fill(.6 + i * .1, .7 - i * .1); m.tag.textContent = '·'; return m })
  minis.forEach((m, i) => s.add(m, s.cue(0, -.1 + i * .15), { anim: 'pop' }))
  const cell = (pair, chg, up) => h('div', { style: { padding: '14px 18px', borderRadius: '12px', background: '#1d2444', minWidth: '230px' } },
    h('div', { style: { font: 'italic 700 28px var(--num)', color: '#f2efe6' } }, pair), h('div', { style: { font: '700 30px Menlo, monospace', color: up ? C.ok : C.pink } }, chg))
  const board = place(h('div', { style: { padding: '26px', borderRadius: '20px', background: '#141a33', border: `4px solid ${C.cyan}`, boxShadow: '0 0 40px rgba(62,242,224,.2)' } },
    h('div', { style: { font: 'italic 700 28px var(--num)', color: C.cyan, letterSpacing: '4px', marginBottom: '14px' } }, 'MARKET BOARD · priced in USDC or EURC'),
    h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3, auto)', gap: '14px' } }, cell('pair A', '▲ price', true), cell('pair B', '▼ price', false), cell('pair C', '▲ price', true), cell('volume', '∑ trades', true), cell('ups', '▲', true), cell('downs', '▼', false))), 1260, 610)
  s.add(board, s.word(1, 'market', -.3), { anim: 'right' })
  const fresh = place(stall(200), 560, 720); fresh.fill(.3, .3); fresh.tag.textContent = 'NEW'
  s.add(fresh, s.word(2, 'new', -.3), { anim: 'pop' })
  s.add(pill(560, 880, 'new pools keep opening', 'cyan', [ic('bolt', 28, '#0f2b2a', 2.4)]), s.word(2, 'opening', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
