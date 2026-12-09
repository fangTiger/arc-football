// 下课：回顾（智能门锁、操作请求、打包者、统一入口）→ 下课铃 → 测验（paymaster 干什么？答案 B：替你付手续费）→ 402 想把答案打包一起交，被拒
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['lock', 'A smart lock', C.cyan, 'smart'], ['mail', 'A request + a bundler', C.yellow, 'request'], ['check', 'An EntryPoint', C.validator, 'EntryPoint']],
  q: 'In ERC-4337, what does a paymaster do?',
  options: [['Stores your key', 'Stores'], ['Pays your fees', 'Pays'], ['Bundles operations', 'Bundles']],
})
