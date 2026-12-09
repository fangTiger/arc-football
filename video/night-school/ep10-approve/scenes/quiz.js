// 下课：回顾（交钥匙、无上限、门禁卡会过期）→ 下课铃 → 测验（用不到的授权怎么办？答案 B：额度改成 0）→ 402 想授权老师代答，被驳回
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['lock', 'Approve = a key', C.yellow, 'key'], ['flame', 'Unlimited = no limit', C.fire, 'Unlimited'], ['clock', 'Passes expire', C.cyan, 'expire']],
  q: 'What should you do with an approval you no longer need?',
  options: [['Leave it', 'Leave'], ['Set it to zero', 'zero'], ['Make it unlimited', 'unlimited']],
})
