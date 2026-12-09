// 下课：回顾（两种币、保险箱、真实成交价）→ 下课铃 → 测验（什么时候结算？答案 B：双方都交付后）→ 402 想先拿答案后付钱，被拒
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['coin', 'USDC ⇄ EURC', C.usdc, 'EURC'], ['lock', 'A safe in the middle', C.yellow, 'safe'], ['check', 'A real price', C.cyan, 'real']],
  q: 'In StableFX, when does a trade settle?',
  options: [['When one side pays', 'one'], ['When both sides have paid in', 'both'], ['When the bank opens', 'bank']],
})
