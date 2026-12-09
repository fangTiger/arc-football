// 刷卡背后的对账单：每刷一次多一行（类型、币种、金额）→ 卡公司 Wirex 在 Arc 上记录这样的流水 → 公开了合约地址，主合约源码经过验证
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { bankCard, statement } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('statement', root)
  sectionTitle(s, 'The statement behind your card', s.start + .2)
  s.add(place(bankCard(260), 560, 430), s.cue(0, -.1), { anim: 'left' })
  const rows = [['Card · shop', 'EUR', '3.00'], ['Online', 'EUR', '24.99'], ['Card · shop', 'SGD', '41.53'], ['Bank transfer', 'GBP', '—']]
  const st = place(statement(rows, 540), 1100, 470)
  s.add(st, s.word(1, 'line', -.3), { anim: 'up' })
  s.add(pill(1100, 260, 'type · currency · amount', 'ghost', [ic('list', 28, '#4a4558', 2.4)]), s.word(1, 'kind', -.3), { anim: 'pop' })
  s.add(pill(820, 720, 'recorded on Arc by a card company: Wirex', 'dark', [ic('link', 30, C.cyan, 2.4)]), s.word(2, 'Wirex', -.3), { anim: 'pop' })
  s.add(pill(820, 810, 'public contract addresses · main contract verified', 'cyan', [ic('check', 28, '#0f2b2a', 3)]), s.word(3, 'published', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
