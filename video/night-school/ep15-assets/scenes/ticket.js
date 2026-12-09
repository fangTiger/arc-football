// 比特币的提货单：cirBTC 一比一代表比特币 → 真币在托管处、提货单在 Arc 上流转 → 就是第 4 课那种提货单，托管要紧 → 只有获批机构能找 Circle 换回 → 百慕大公司发行、Circle National Trust 托管 → 储备数据上链可查 → 402：全看金库？→ 储备证明不是全部
import { Scene, place, prog } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { claimTicket, vault } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('ticket', root)
  sectionTitle(s, 'A claim ticket for bitcoin', s.start + .2)
  s.add(place(vault(220), 560, 450), s.word(1, 'custody', -.3), { anim: 'pop' })
  s.add(pill(560, 610, 'real BTC · in custody', 'ghost', [ic('lock', 28, '#4a4558', 2.4)]), s.word(1, 'custody', -.1), { anim: 'pop' })
  const tk = place(claimTicket(270), 960, 450)
  s.add(tk, s.word(0, 'cirBTC', -.3), { anim: 'pop' })
  s.add(pill(960, 300, '1 cirBTC = 1 BTC', 'cyan', [ic('link', 28, '#0f2b2a', 2.4)]), s.word(0, 'one for one', -.3), { anim: 'pop' })
  s.add(pill(960, 610, 'like the ticket from lesson 4', 'ghost', [ic('stamp', 28, '#4a4558', 2.4)]), s.cue(2, -.1), { out: s.cue(4, -.1), anim: 'pop' })
  s.add(pill(1400, 360, 'redeem: approved institutions only', 'dark', [ic('ban', 30, C.pink, 2.4)]), s.word(3, 'institutions', -.3), { anim: 'pop' })
  s.add(pill(1400, 450, 'issuer: Circle’s Bermuda company', 'ghost'), s.word(4, 'Bermuda', -.3), { anim: 'pop' })
  s.add(pill(1400, 530, 'custody: Circle National Trust', 'ghost'), s.word(4, 'held', -.3), { anim: 'pop' })
  s.add(pill(1400, 610, 'reserve data on-chain', 'cyan', [ic('eye', 28, '#0f2b2a', 2.4)]), s.word(5, 'Reserve', -.3), { anim: 'pop' })
  s.add(pill(960, 760, 'proof of reserves helps · not the whole picture', 'dark', [ic('shield', 30, C.yellow, 2.4)]), s.cue(8, -.1), { anim: 'pop' })
  const TM = s.word(1, 'moves', -.2)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(6, -.1), 1760, 930, { mood: 'confused', hop: true })
  B.key(s.cue(7, .3), 1760, 930, { mood: 'idle' })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) { const k = prog(t, TM, 1.6); tk.dataset.tf = ` translateY(${(Math.sin(k * Math.PI) * -40).toFixed(1)}px) rotate(${(Math.sin(k * Math.PI * 2) * 6).toFixed(1)}deg)` }
      s.update(t)
    },
  }
}
