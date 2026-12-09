// 开头 3 秒：公布第 6 集答案 B（x402 里通常由 facilitator 把付款送上链）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'In x402, who usually puts the payment on-chain?', options: ['The payer', 'A facilitator', 'Nobody at all'], right: 1, pill: 'usually a facilitator', pillIcon: 'coin' })
