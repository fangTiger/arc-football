// 开头 3 秒：公布第 1 集小测验答案 B（约每半秒一个块）
import { h, Scene } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('answer', root)
  sectionTitle(s, 'Answer from last class', s.start + .1)
  const opt = (k, text, right) => h('div.row', { style: { font: 'italic 700 40px var(--num)', margin: '10px 0', opacity: right ? 1 : .4 } },
    h('span', { style: { width: '56px', height: '56px', borderRadius: '50%', background: right ? C.ok : C.grey, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } }, 'ABC'[k]), text,
    right ? ic('check', 46, C.ok, 3.4) : null)
  const b = opt(1, 'About every half second', true)
  const q = card(960, 500, 1160, 360, [h('div', { style: { padding: '36px 56px' } },
    h('div.chalk', { style: { fontSize: '46px', color: '#1d1a26', marginBottom: '14px' } }, 'How often does Arc make a new block?'),
    opt(0, 'Every 12 seconds'), b, opt(2, 'Every 10 minutes'))], { tab: C.pink })
  s.add(q, s.start + .15, { anim: 'pop' })
  s.fx(b, s.word(0, 'B.', -.1), { anim: 'pop' })
  s.add(pill(960, 770, '≈ 0.5 s per block', 'cyan', [ic('clock', 30, '#0f2b2a', 2.6)]), s.word(0, 'half', -.2), { anim: 'pop' })

  U.key(0, 200, 930, { mood: 'explain', dur: 0 })
  B.key(0, 1730, 930, { mood: 'idle', dur: 0 })
  B.key(s.word(0, 'B.'), 1730, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
