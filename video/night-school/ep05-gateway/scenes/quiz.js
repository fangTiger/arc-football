// 下课：回顾 → 下课铃 → 测验（经 Gateway 转到 Arc 的转账费？答案 B 零，gas 照付）→ 402 想把答案存进金库
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['tag', 'Load the card', C.pink, 'Load'], ['coin', 'One balance', C.usdc, 'balance'], ['pin', 'Spend it anywhere', C.cyan, 'anywhere']],
  q: 'Transfer fee for moving USDC to Arc through Gateway?',
  options: [['One percent', 'One percent'], ['Zero', 'zero'], ['Ten dollars', 'ten']],
})
