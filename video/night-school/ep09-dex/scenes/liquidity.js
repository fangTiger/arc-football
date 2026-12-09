// 流动性：谁都能给摊位进货 → 两种币一起存进池子 = 添加流动性 → 每笔成交付手续费，被用到的币的主人分
// → 以后能撤出 → 价格一变撤出组合不同、价值可能不如一直拿着 → 不是白捡的钱，不构成投资建议
import { h, Scene, place } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'
import { stall, BTC } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('liquidity', root)
  sectionTitle(s, 'Stocking the stall', s.start + .2)
  const O = s.cue(4, -.3)
  const st = place(stall(460), 760, 470)
  st.fill(.9, .9); st.tag.textContent = 'pool'
  s.add(st, s.start + .1, { out: O, anim: 'fade' })
  const crate = (col, label) => h('div', { style: { width: '120px', height: '90px', borderRadius: '10px', background: '#8a6a44', border: `5px solid ${col}`, display: 'flex', alignItems: 'center', justifyContent: 'center', font: 'italic 700 26px var(--num)', color: '#fff' } }, label)
  s.add(place(h('div', { style: { display: 'flex', gap: '16px' } }, crate(C.usdc, 'USDC'), crate(BTC, 'cirBTC')), 1300, 400), s.word(1, 'both', -.3), { out: O, anim: 'right' })
  s.add(pill(1300, 520, 'adding liquidity', 'cyan', [ic('arrowIn', 30, '#0f2b2a', 2.4)]), s.word(1, 'liquidity', -.3), { out: O, anim: 'pop' })
  s.add(pill(1300, 610, 'each trade pays a small fee → shared', '', [ic('coin', 30, '#fff', 2.4)]), s.word(2, 'fee', -.3), { out: O, anim: 'pop' })
  s.add(pill(1300, 700, 'take it back out any time', 'ghost', [ic('arrowOut', 28, '#4a4558', 2.4)]), s.word(3, 'back', -.3), { out: O, anim: 'pop' })
  // 风险卡
  const risk = card(960, 500, 1000, 300, [h('div', { style: { padding: '34px 46px' } },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '16px' } }, ic('flame', 56, C.fire, 2.2), h('div.chalk', { style: { fontSize: '50px', color: C.fire } }, 'The risk')),
    h('div', { style: { font: 'italic 700 36px/1.4 var(--num)', color: '#1d1a26', marginTop: '16px' } }, 'prices move → you get back a different mix,', h('br'), 'sometimes worth less than just holding'))], { tab: C.fire })
  s.add(risk, s.cue(4, -.1), { anim: 'up' })
  s.add(pill(960, 760, 'not free money · not investment advice', 'dark', [ic('ban', 30, C.pink, 2.4)]), s.cue(5, -.1), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(4, .3), 1760, 930, { mood: 'confused', shake: true })
  return { update: t => s.update(t) }
}
