// 和上节课的区别：CCTP 一趟一趟搬（货车）vs Gateway 先由你充好卡、在哪儿就在哪儿花（储值卡）→ 经 Gateway 进出 Arc 转账费为零，gas 照付
import { h, Scene } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'
import { truck } from '../../ep04-cctp/scenes/vehicles.js'
import { giftCard } from './card-art.js'

export function build(root, { U, B }) {
  const s = new Scene('compare', root)
  sectionTitle(s, 'CCTP vs Gateway', s.start + .2)
  const O = s.cue(3, -.3)
  const side = (art, title, sub, col) => card(0, 0, 620, 380, [h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '26px', gap: '10px' } },
    h('div', { html: art }), h('div.chalk', { style: { fontSize: '52px', color: col } }, title), h('div', { style: { font: 'italic 700 32px var(--num)', color: '#1d1a26' } }, sub))], { tab: col })
  const L = side(truck(240), 'CCTP', 'one trip at a time', '#5c6b8a'), R = side(giftCard(300), 'Gateway', 'load once, spend anywhere', C.usdc)
  L.style.left = '620px'; L.style.top = '480px'; R.style.left = '1300px'; R.style.top = '480px'
  s.add(L, s.word(1, 'CCTP', -.2), { out: O, anim: 'left' })
  s.add(R, s.word(2, 'Gateway', -.2), { out: O, anim: 'right' })
  const box = dataBox(900, 480, 1000, { n: '0', d: 'Gateway transfer fee, to or from Arc', x: 'gas still applies', s: 'developers.circle.com · checked Dec 10, 2026' })
  s.add(box, s.cue(3, -.1))
  s.fx(box.querySelector('.x'), s.word(3, 'gas', -.2), { anim: 'left' })
  s.add(pill(960, 820, 'no more bridge marathons', 'cyan', [ic('check', 30, '#0f2b2a', 3)]), s.cue(4, .2), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(4, -.1), 1760, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
