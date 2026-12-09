// 下课：回顾 → 下课铃 → 测验（用 CCTP 跨链，到对面的是什么？答案 B 原生 USDC）→ 402 想要一张答案欠条
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['flame', 'Burn here', C.fire, 'Burn'], ['stamp', 'A signed receipt', C.arcCyan, 'receipt'], ['coin', 'Mint there', C.usdc, 'Mint']],
  q: 'With CCTP, what lands on the other chain?',
  options: [['A wrapped token', 'wrapped'], ['Native USDC', 'native'], ['Some other coin', 'other']],
})
