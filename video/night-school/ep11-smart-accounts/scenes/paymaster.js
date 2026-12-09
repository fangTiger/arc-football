// Paymaster：替你付手续费的人 → 很多时候像饭桌上抢着买单的朋友 → Arc 的 gas 用 USDC 付，paymaster 付的也是 USDC → 402：这顿你请！
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('paymaster', root)
  sectionTitle(s, 'Paymaster: who picks up the bill', s.start + .2)
  const bill = place(h('div', { style: { width: '300px', padding: '26px', borderRadius: '10px', background: '#fbfaf6', boxShadow: '0 12px 28px rgba(0,0,0,.3)', font: '600 26px/1.8 Menlo, monospace', color: '#1d1a26' } },
    h('div', { style: { font: 'italic 700 32px var(--num)', textAlign: 'center', marginBottom: '8px' } }, 'BILL'), h('div', {}, 'gas ........ ✓'), h('div', {}, 'paid in USDC'), h('div', { style: { borderTop: '2px dashed #c9c3b5', marginTop: '10px', paddingTop: '6px', color: C.ok } }, 'paid by: paymaster')), 760, 500)
  s.add(bill, s.cue(0, -.1), { anim: 'pop' })
  s.add(pill(1260, 420, 'paymaster', 'cyan', [ic('coin', 30, '#0f2b2a', 2.4)]), s.word(0, 'paymaster', -.3), { anim: 'pop' })
  s.add(pill(1260, 510, 'often: a friend who picks up the bill', 'ghost', [ic('users', 28, '#4a4558', 2.4)]), s.word(1, 'friend', -.3), { anim: 'pop' })
  s.add(pill(1260, 620, 'on Arc, gas = USDC', 'dark', [ic('coin', 30, C.usdc, 2.4)]), s.word(2, 'USDC', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(3, -.1), 1760, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
