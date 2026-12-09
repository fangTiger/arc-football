// 怎么运作：铸造（获批机构存入美元 / 从别的链跨进来）与销毁（获批机构赎回美元 / 跨去别的链）；每次铸造都记在链上
import { h, Scene } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('mint', root)
  sectionTitle(s, 'Mint and burn', s.start + .2)
  const row = (icon, col, text) => h('div.row', { style: { font: 'italic 700 34px var(--num)', margin: '18px 0', color: '#1d1a26' } }, ic(icon, 40, col, 2.4), text)
  const side = (title, sub, icon, col, rows) => card(0, 0, 640, 470, [h('div', { style: { padding: '34px 40px' } },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '18px' } }, ic(icon, 74, col, 2.2), h('div', {}, h('div.chalk', { style: { fontSize: '62px', color: col } }, title), h('div.lab', {}, sub))),
    h('div', { style: { height: '2px', background: '#e3dfd5', margin: '20px 0 6px' } }), ...rows)], { tab: col })
  const m1 = row('bill', C.cash, 'approved business deposits $'), m2 = row('arrowIn', C.usdc, 'crosses in from another chain')
  const b1 = row('bill', C.cash, 'approved business redeems for $'), b2 = row('arrowOut', C.fire, 'crosses out to another chain')
  const L = side('MINT', 'NEW USDC APPEARS', 'coin', C.usdc, [m1, m2]), R = side('BURN', 'USDC IS TAKEN AWAY', 'flame', C.fire, [b1, b2])
  L.style.left = '620px'; L.style.top = '500px'; R.style.left = '1300px'; R.style.top = '500px'
  s.add(L, s.word(0, 'minting', -.3), { anim: 'left' })
  s.fx(m1, s.word(1, 'deposits', -.3), { anim: 'left' })
  s.fx(m2, s.word(2, 'crosses', -.3), { anim: 'left' })
  s.add(R, s.word(3, 'burning', -.6), { anim: 'right' })
  s.fx(b1, s.word(4, 'redeems', -.3), { anim: 'left' })
  s.fx(b2, s.word(5, 'crosses', -.3), { anim: 'left' })
  s.add(pill(960, 820, 'every mint is on-chain · anyone can check', '', [ic('eye', 30, '#fff', 2.4)]), s.word(7, 'on-chain', -.2), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.word(3, 'well'), 1730, 930, { mood: 'happy', hop: true })
  B.key(s.cue(6, -.1), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.word(7, 'anyone'), 1730, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
