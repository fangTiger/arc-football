// 下课：回顾（初始化=交房、代理=装修、所有者=房产证）→ 下课铃 → 测验（可升级代理升级后什么不变？答案 A：地址）→ 402 想以后升级答案，被拒
import { C } from '../../src/ui.js'
import { quizScene } from '../../src/common.js'
export const build = (root, cast) => quizScene(root, cast, {
  recap: [['stamp', 'Initialize = handover', C.yellow, 'Initialize'], ['loop', 'Proxy = renovate', C.cyan, 'Proxy'], ['lock', 'Owner = holds the deed', C.pink, 'Owner']],
  q: 'When an upgradeable proxy is upgraded, what stays the same?',
  options: [['Its address', 'address'], ['Its logic', 'logic'], ['Nothing at all', 'nothing']],
})
