// 下课：回顾（cirBTC = 比特币提货单、NFT = 号码不同的门票）→ 下课铃 → 测验（哪个也是 NFT？答案 B：代理人身份证）→ 402 想铸“正确”票，被拒
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
import { BTC } from './art.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['stamp', 'cirBTC = claim ticket', BTC, 'claim'], ['list', 'Both are tickets', C.yellow, 'tickets'], ['hash', 'NFT = unique number', C.validator, 'unique']],
  q: 'On Arc, which of these is also an NFT?',
  options: [['A USDC payment', 'payment'], ['An agent’s ID', 'agent'], ['A gas fee', 'gas']],
})
