// 下课：回顾 → 下课铃 → 测验（经 CCTP 离开 Arc 时，USDC 在 Arc 上会怎样？答案 B 销毁）→ 402 想自己印答案
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['ban', 'No free printers', C.pink, 'printers'], ['coin', 'Every mint has a reason', C.usdc, 'reason'], ['eye', 'Watch the gate', C.cyan, 'gate']],
  q: 'USDC leaves Arc through CCTP. What happens to it on Arc?',
  options: [['It’s minted', 'minted'], ['It’s burned', 'burned'], ['It’s frozen', 'frozen']],
})
