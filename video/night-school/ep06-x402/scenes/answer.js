// 开头 3 秒：公布第 5 集答案 B（经 Gateway 转到 Arc 转账费为零，gas 照付）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'Transfer fee for moving USDC to Arc through Gateway?', options: ['One percent', 'Zero', 'Ten dollars'], right: 1, pill: 'zero transfer fee · gas still applies', pillIcon: 'coin' })
