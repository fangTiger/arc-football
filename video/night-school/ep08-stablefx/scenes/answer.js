// 开头 3 秒：公布第 7 集答案 B（ERC-8004 代理身份是一个 NFT）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'On Arc, what is an ERC-8004 agent identity?', options: ['A password', 'An NFT', 'A bank account'], right: 1, pill: 'your agent ID is an NFT', pillIcon: 'tag' })
