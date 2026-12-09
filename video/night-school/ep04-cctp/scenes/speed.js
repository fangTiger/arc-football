// 两档速度：标准档（货车）等源链完全确认、多数线路免 CCTP 费用、以太坊约 15–19 分钟；快速档（跑车）通常几秒、少量费用、共享额度；门槛 2000 对 1000；从 Arc 出发约半秒
import { h, Scene } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'
import { truck, sportsCar } from './vehicles.js'

export function build(root, { U, B }) {
  const s = new Scene('speed', root)
  sectionTitle(s, 'Two speeds', s.start + .2)
  const O = s.cue(6, -.3)
  const chip = (txt, col) => h('span', { style: { padding: '4px 16px', borderRadius: '999px', background: col, color: '#fff', font: 'italic 700 26px var(--num)' } }, txt)
  const lane = (y, art, title, col, rows, th) => card(960, y, 1240, 230, [h('div', { style: { display: 'flex', alignItems: 'center', height: '100%', padding: '0 40px', gap: '36px' } },
    h('div', { html: art, style: { width: '250px', flex: 'none' } }),
    h('div', {}, h('div', { style: { display: 'flex', alignItems: 'center', gap: '16px' } }, h('div.chalk', { style: { fontSize: '52px', color: col } }, title), th), ...rows))], { tab: col })
  const row = txt => h('div', { style: { font: 'italic 700 32px var(--num)', color: '#1d1a26', marginTop: '8px' } }, txt)
  const a1 = row('waits for full finality · free on most routes (gas still applies)'), a2 = row('from Ethereum: ≈ 15–19 minutes'), t1 = chip('finality 2000', C.grey)
  const f1 = row('usually seconds · small fee'), f2 = row('shared cap on how much'), t2 = chip('finality 1000', C.pink)
  const L1 = lane(360, truck(230), 'STANDARD', '#5c6b8a', [a1, a2], t1), L2 = lane(630, sportsCar(240), 'FAST', C.pink, [f1, f2], t2)
  s.add(L1, s.word(1, 'Standard', -.2), { out: O, anim: 'left' })
  s.fx(a1, s.word(1, 'finality', -.2), { anim: 'left' })
  s.fx(a2, s.word(2, 'Ethereum', -.2), { anim: 'left' })
  s.add(L2, s.word(3, 'Fast', -.2), { out: O, anim: 'left' })
  s.fx(f1, s.word(3, 'seconds', -.2), { anim: 'left' })
  s.fx(f2, s.word(4, 'cap', -.2), { anim: 'left' })
  s.fx(t1, s.word(5, 'Standard', -.1), { anim: 'pop' })
  s.fx(t2, s.word(5, 'Fast', -.1), { anim: 'pop' })
  s.add(pill(960, 850, 'Circle docs · checked Dec 10, 2026', 'ghost'), s.word(2, 'minutes', -.1), { out: O, anim: 'pop' })
  const box = dataBox(960, 480, 1000, { n: '≈ 0.5 s', d: 'Arc as the source chain: 1 block', x: 'Standard is already quick', s: 'developers.circle.com · checked Dec 10, 2026' })
  s.add(box, s.cue(6, -.1))
  s.fx(box.querySelector('.x'), s.word(6, 'Standard', -.2), { anim: 'left' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1780, 930, { mood: 'idle' })
  B.key(s.word(2, 'nineteen'), 1780, 930, { mood: 'confused', shake: true })
  B.key(s.word(3, 'seconds'), 1780, 930, { mood: 'happy', hop: true })
  B.key(s.word(6, 'quick'), 1780, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
