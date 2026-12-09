// 对照：游戏厅占卜亭每次 0.05 USDC，但那是人在钱包里点确认（普通转账，不走 x402）；x402 让程序自己完成同样的事
import { h, Scene } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('arcade', root)
  sectionTitle(s, 'Same idea, two ways', s.start + .2)
  const side = (title, lines, icon, col) => card(0, 0, 640, 380, [h('div', { style: { padding: '32px 40px' } },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '16px' } }, ic(icon, 64, col, 2.2), h('div.chalk', { style: { fontSize: '46px', color: col } }, title)),
    h('div', { style: { height: '2px', background: '#e3dfd5', margin: '18px 0 6px' } }),
    ...lines.map(t => h('div', { style: { font: 'italic 700 34px/1.2 var(--num)', color: '#1d1a26', margin: '14px 0' } }, t)))], { tab: col })
  const L = side('Fortune booth', ['0.05 USDC per reading', 'a person taps “confirm”', 'in a wallet'], 'users', C.validator)
  const R = side('x402', ['tiny price per request', 'a program pays', 'on its own'], 'bolt', C.pink)
  L.style.left = '620px'; L.style.top = '500px'; R.style.left = '1300px'; R.style.top = '500px'
  s.add(L, s.word(0, 'fortune', -.3), { anim: 'left' })
  s.add(pill(620, 260, 'Arcade · 游戏厅', 'dark', [ic('pin', 28, C.cyan, 2.4)]), s.word(0, 'Arcade', -.2), { anim: 'pop' })
  s.add(R, s.word(2, 'program', -.4), { anim: 'right' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.word(2, 'own'), 1760, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
