// 代理经济：ERC-8004 身份（谁）+ x402 收付钱（钱包）= Arc 文档里的 agentic economy
import { h, Scene, place } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'
import { badgeCard } from './badge-art.js'

export function build(root, { U, B }) {
  const s = new Scene('economy', root)
  sectionTitle(s, 'The agentic economy', s.start + .2)
  s.add(place(h('div', {}, badgeCard(200, { id: 'ERC-8004', name: 'ID', col: C.cyan })), 560, 480), s.cue(0, -.1), { anim: 'left' })
  s.add(pill(560, 760, 'ERC-8004 · who', 'cyan'), s.cue(0, .2), { anim: 'pop' })
  s.add(place(h('div', { style: { font: '700 120px var(--num)', color: '#fff' } }, '+'), 860, 480), s.word(0, 'x402', -.3), { anim: 'pop' })
  const coin = place(h('div', { style: { width: '220px', height: '220px', borderRadius: '50%', background: C.usdc, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 40px ${C.usdc}` } }, ic('coin', 130, '#fff', 2)), 1160, 480)
  s.add(coin, s.word(0, 'x402', -.2), { anim: 'pop' })
  s.add(pill(1160, 760, 'x402 · pay and get paid', '', [ic('coin', 28, '#fff', 2.4)]), s.word(0, 'pay', -.2), { anim: 'pop' })
  s.add(pill(860, 880, 'Arc’s docs: the agentic economy', 'dark', [ic('bolt', 30, C.pink, 2.4)]), s.word(1, 'agentic', -.3), { anim: 'up' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.word(1, 'agentic'), 1760, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
