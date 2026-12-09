// 开头 3 秒：公布第 11 集答案 B（paymaster 替你付手续费）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'In ERC-4337, what does a paymaster do?', options: ['Stores your key', 'Pays your fees', 'Bundles operations'], right: 1, pill: 'a paymaster pays your fees', pillIcon: 'coin' })
