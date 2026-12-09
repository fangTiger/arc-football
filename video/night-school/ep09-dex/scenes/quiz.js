// 下课：回顾（自动报价、一换一、谁都能进货）→ 下课铃 → 测验（添加流动性能赚什么？答案 B：交易手续费分成）→ 402 拿猜测进货，被拒
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['bolt', 'A pool prices itself', C.cyan, 'prices'], ['loop', 'Swap one for another', C.usdc, 'Swap'], ['users', 'Anyone can stock it', C.pink, 'Anyone']],
  q: 'When you add liquidity to a pool, what can you earn?',
  options: [['Bank interest', 'interest'], ['A share of trading fees', 'share'], ['Free coins', 'free']],
})
