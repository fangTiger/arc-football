// 开头 3 秒：公布第 9 集答案 B（添加流动性赚交易手续费分成）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'When you add liquidity to a pool, what can you earn?', options: ['Bank interest', 'A share of trading fees', 'Free coins'], right: 1, pill: 'a share of the trading fees', pillIcon: 'coin' })
