// 怎么运作：① 在任一支持的链存进 Gateway（金库合约，没有你的授权 Circle 也动不了）→ ② 要在哪条链用就在那边取（存款确认后，按 Circle 说法转账不到半秒）→ 后台源链稍后补账、金库按批次记录
import { h, Scene, svgLayer } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('how', root)
  sectionTitle(s, 'How it works', s.start + .2)
  const row = (icon, col, text) => h('div.row', { style: { font: 'italic 700 32px/1.15 var(--num)', margin: '16px 0', color: '#1d1a26' } }, ic(icon, 38, col, 2.4), text)
  const side = (n, title, col, rows) => card(0, 0, 640, 400, [h('div', { style: { padding: '30px 38px' } },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '16px' } },
      h('div', { style: { width: '58px', height: '58px', borderRadius: '50%', background: col, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', font: 'italic 700 34px var(--num)' } }, n),
      h('div.chalk', { style: { fontSize: '50px', color: col } }, title)),
    h('div', { style: { height: '2px', background: '#e3dfd5', margin: '18px 0 4px' } }), ...rows)], { tab: col })
  const a1 = row('pin', C.usdc, 'on any supported chain'), a2 = row('shield', '#c99a12', 'into a vault contract'), a3 = row('lock', C.pink, 'moves only with your authorization')
  const b1 = row('pin', C.cyan, 'ask on the chain you need'), b2 = row('clock', C.cyan, 'under 0.5 s once your deposit is final (Circle)')
  const L = side('1', 'Deposit', C.usdc, [a1, a2, a3]), R = side('2', 'Spend anywhere', '#14a89a', [b1, b2])
  L.style.left = '620px'; L.style.top = '470px'; R.style.left = '1300px'; R.style.top = '470px'
  s.add(L, s.word(0, 'Step one', -.2), { anim: 'left' })
  s.fx(a1, s.word(0, 'any', -.2), { anim: 'left' })
  s.fx(a2, s.word(1, 'vault', -.2), { anim: 'left' })
  s.fx(a3, s.word(1, 'authorization', -.4), { anim: 'left' })
  s.add(R, s.word(2, 'Step two', -.2), { anim: 'right' })
  s.fx(b1, s.word(2, 'ask', -.2), { anim: 'left' })
  s.fx(b2, s.word(3, 'half', -.4), { anim: 'left' })
  // 批次：一排小运钞车
  const vans = svgLayer(1920, 140, Array.from({ length: 6 }, (_, k) => `<g transform="translate(${560 + k * 140} 30)"><rect width="110" height="56" rx="10" fill="${C.yellow}"/><rect x="74" y="10" width="26" height="20" rx="4" fill="#1d2444"/><circle cx="26" cy="62" r="12" fill="#2b2340"/><circle cx="86" cy="62" r="12" fill="#2b2340"/></g>`).join(''))
  vans.style.top = '720px'
  s.add(vans, s.word(4, 'batches', -.6), { anim: 'up' })
  s.add(pill(960, 880, 'the first chain settles up later · logged in batches', 'dark', [ic('list', 30, C.cyan, 2.4)]), s.word(4, 'batches', -.3), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.word(3, 'half'), 1760, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
