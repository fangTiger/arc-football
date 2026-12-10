// 号码各不相同的门票：cirBTC 每张一样、NFT 不是 → NFT 独一无二，常见标准 ERC-721 → 图片往往存在别处，门票只是指向它 → 代理人身份证是 NFT（第 7 课）→ 第 9 课那种池子里做市头寸也是 NFT
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { numTicket, claimTicket } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('nft', root)
  sectionTitle(s, 'Tickets with their own numbers', s.start + .2)
  const ids = ['0041', '0042', '0043', '0044']
  ids.forEach((n, i) => s.add(place(numTicket(n, [C.validator, C.pink, C.cyan, C.yellow][i], 170), 500 + i * 200, 330), s.word(0, 'tickets', -.2) + i * .2, { anim: 'pop' }))
  // 对照：三张一模一样的 cirBTC 票叠在右侧，到“每个都独一无二”时退场
  ;[0, 1, 2].forEach(i => s.add(place(claimTicket(200), 1460 + i * 34, 310 + i * 26), s.word(1, 'cirBTC', -.3) + i * .15, { out: s.word(2, 'unique', -.2), anim: 'pop' }))
  s.add(pill(800, 460, 'cirBTC: all the same · NFT: each unique', 'ghost', [ic('hash', 28, '#4a4558', 2.4)]), s.word(1, 'NFTs', -.3), { anim: 'pop' })
  s.add(pill(800, 540, 'standard: ERC-721', 'cyan', [ic('tag', 28, '#0f2b2a', 2.4)]), s.word(2, 'ERC-721', -.3), { anim: 'pop' })
  s.add(pill(800, 620, 'the picture lives elsewhere · the ticket points to it', 'dark', [ic('link', 30, C.yellow, 2.4)]), s.word(3, 'picture', -.3), { anim: 'pop' })
  s.add(place(numTicket('agent', C.pink, 200, 'ID · lesson 7'), 1360, 380), s.word(4, 'agent', -.3), { anim: 'right' })
  s.add(place(numTicket('pool', C.cyan, 200, 'position · lesson 9'), 1360, 560), s.word(5, 'liquidity', -.3), { anim: 'right' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.word(4, 'agent'), 1760, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
