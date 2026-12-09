// 开头 3 秒：公布第 2 集答案 C（任何人都看得到）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'Who can see 402’s 5 USDC transfer?', options: ['Just the friend', 'Just the two of them', 'Anyone'], right: 2, pill: 'transactions are public', pillIcon: 'eye' })
