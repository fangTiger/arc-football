// 下课：回顾（工牌、点评、质检）→ 下课铃 → 测验（ERC-8004 代理身份是什么？答案 B：一个 NFT）→ 402 拿工牌当答案，被拒
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['tag', 'Badge', C.cyan, 'Badge'], ['chat', 'Reviews', C.yellow, 'reviews'], ['stamp', 'Inspection', C.validator, 'inspection']],
  q: 'On Arc, what is an ERC-8004 agent identity?',
  options: [['A password', 'password'], ['An NFT', 'NFT'], ['A bank account', 'bank']],
})
