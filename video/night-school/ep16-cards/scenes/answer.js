// 开头 3 秒：公布第 15 集答案 B（代理人身份证也是 NFT）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'On Arc, which of these is also an NFT?', options: ['A USDC payment', 'An agent’s ID', 'A gas fee'], right: 1, pill: 'an agent’s ID is an NFT', pillIcon: 'hash' })
