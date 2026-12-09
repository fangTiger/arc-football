// 代码当铺：规则全部公开、由代码执行 → 先锁进抵押物，再借出比它价值低的 USDC → 超额抵押：每笔借款开始时抵押物都比欠款多
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { coin, stack, rules, BTC } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('pawn', root)
  sectionTitle(s, 'A pawnshop run by code', s.start + .2)
  s.add(place(rules(['collateral first', 'borrow less than it', 'cross the line → liquidated', 'enforced by code']), 520, 420), s.word(0, 'rule', -.3), { anim: 'left' })
  const glass = place(h('div', { style: { width: '300px', height: '260px', borderRadius: '16px', border: '6px solid rgba(255,255,255,.6)', background: 'rgba(120,180,255,.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' } }, coin(170, 'cirBTC', BTC)), 1020, 440)
  s.add(glass, s.word(1, 'collateral', -.3), { anim: 'pop' })
  s.add(pill(1020, 620, 'collateral · locked', 'ghost', [ic('lock', 28, '#4a4558', 2.4)]), s.word(1, 'lock', -.2), { anim: 'pop' })
  s.add(place(stack(4, 160), 1420, 460), s.word(1, 'borrow', -.3), { anim: 'right' })
  s.add(pill(1420, 620, 'USDC · worth less', 'cyan', [ic('coin', 28, '#0f2b2a', 2.4)]), s.word(1, 'less', -.3), { anim: 'pop' })
  s.add(pill(1200, 780, 'overcollateralized: more collateral than debt', 'dark', [ic('shield', 30, C.cyan, 2.4)]), s.word(2, 'overcollateralized', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
