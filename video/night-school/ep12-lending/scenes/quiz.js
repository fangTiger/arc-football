// 下课：回顾（锁抵押借得少、存款人赚利息、盯清算线）→ 下课铃 → 测验（利用率上升时借款利率？答案 B：上升）→ 402 想借答案，没抵押不借
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['lock', 'Lock collateral, borrow less', C.yellow, 'collateral'], ['coin', 'Depositors earn interest', C.cash, 'Depositors'], ['flame', 'Watch the liquidation line', C.fire, 'liquidation']],
  q: 'When a pool’s utilization goes up, what happens to the borrowing rate?',
  options: [['It goes down', 'down'], ['It goes up', 'up'], ['It stays the same', 'same']],
})
