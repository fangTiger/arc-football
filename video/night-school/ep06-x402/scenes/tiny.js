// 金额可以很小、甚至不到一分钱；不用开账户、不用订阅，用多少付多少
import { h, Scene, place } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('tiny', root)
  sectionTitle(s, 'Tiny prices', s.start + .2)
  const box = dataBox(960, 400, 900, { n: '< $0.01', d: 'can be the price of one request', s: 'pay per use' })
  s.add(box, s.word(0, 'tiny', -.3))
  const no = (x, text, w) => {
    const c = card(x, 720, 360, 140, [h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '14px', font: 'italic 700 40px var(--num)', color: '#6b6577' } }, ic('users', 46, C.grey, 2.2), text)], { tab: C.grey })
    s.add(c, s.word(1, w, -.3), { anim: 'up' })
    s.add(place(h('div', {}, ic('cross', 150, C.pink, 3)), x, 720), s.word(1, w, .1), { anim: 'pop' })
  }
  no(760, 'accounts', 'accounts'); no(1160, 'subscriptions', 'subscriptions')
  s.add(pill(960, 870, 'pay for exactly what you use', 'cyan', [ic('check', 30, '#0f2b2a', 3)]), s.word(1, 'exactly', -.2), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'happy' })
  B.key(s.word(1, 'exactly'), 1730, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
