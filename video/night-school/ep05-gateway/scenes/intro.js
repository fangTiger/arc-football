// 一句话 + 比喻：Gateway = 一份统一的 USDC 余额；连锁店储值卡，充一次值哪家分店都能刷；存款分散在多条链，看到的是一份余额
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { giftCard } from './card-art.js'

export function build(root, { U, B }) {
  const s = new Scene('intro', root)
  sectionTitle(s, 'What is Gateway?', s.start + .2)
  s.add(pill(960, 260, 'one unified USDC balance', 'dark', [ic('coin', 30, C.usdc, 2.2)]), s.word(0, 'unified', -.2), { anim: 'pop' })
  const cardEl = place(h('div', { html: giftCard(500) }), 960, 480)
  s.add(cardEl, s.word(1, 'prepaid', -.3), { anim: 'pop' })
  ;['A', 'B', 'C'].forEach((c, i) => s.add(pill(560 + i * 400, 760, `Chain ${c} branch ✓`, 'cyan', [ic('pin', 28, '#0f2b2a', 2.4)]), s.word(2, 'every', -.2 + i * .15), { anim: 'pop' }))
  s.add(pill(960, 850, 'deposits on many chains → one balance', '', [ic('loop', 30, '#fff', 2.4)]), s.word(3, 'one balance', -.3), { anim: 'pop' })
  s.add(place(h('div.lab', { style: { color: '#9e988b' } }, 'also for EURC and cirBTC · one balance per asset'), 960, 330), s.word(3, 'different', -.2), { anim: 'fade' })

  U.key(s.cue(0, -.4), 200, 930, { mood: 'explain' })
  B.key(s.cue(0, -.4), 1730, 930, { mood: 'idle' })
  B.key(s.word(2, 'every'), 1730, 930, { mood: 'happy', hop: true })
  return { update(t) { if (t >= s.start - .1 && t <= s.end + .1) cardEl.dataset.tf = ` rotate(${(Math.sin(t * 1.4) * 2).toFixed(2)}deg)`; s.update(t) } }
}
