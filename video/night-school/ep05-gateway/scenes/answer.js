// 开头 3 秒：公布第 4 集答案 B（到对面的是原生 USDC）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'With CCTP, what lands on the other chain?', options: ['A wrapped token', 'Native USDC', 'Some other coin'], right: 1, pill: 'native USDC, no wrapping', pillIcon: 'coin' })
