// 下课：回顾 → 下课铃 → 测验（x402 里通常由谁把付款送上链？答案 B facilitator）→ 402 想签名换答案
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['chat', 'Code 402', C.pink, 'Code'], ['coin', 'Coin in, answer out', C.usdc, 'Coin'], ['search', 'Often under a cent', C.cyan, 'cent']],
  q: 'In x402, who usually puts the payment on-chain?',
  options: [['The payer', 'payer'], ['A facilitator', 'facilitator'], ['Nobody at all', 'nobody']],
})
