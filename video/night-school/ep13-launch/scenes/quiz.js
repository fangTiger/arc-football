// 下课：回顾（谁都能发、传单满天飞、认地址）→ 下课铃 → 测验（新币名字证明什么？答案 C：什么也证明不了）→ 402 想发“正确答案币”，被拒
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['users', 'Anyone can launch', C.pink, 'launch'], ['list', 'Flyers everywhere', C.yellow, 'Flyers'], ['search', 'Check the address', C.cyan, 'address']],
  q: 'On Arc, what does a new coin’s name prove?',
  options: [['That a company made it', 'company'], ['That it’s safe', 'safe'], ['Nothing at all', 'nothing']],
})
