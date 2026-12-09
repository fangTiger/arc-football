// 开头 3 秒：公布第 3 集答案 B（经 CCTP 离开 Arc 时，USDC 在 Arc 上被销毁）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'USDC leaves Arc through CCTP. What happens to it on Arc?', options: ['It’s minted', 'It’s burned', 'It’s frozen'], right: 1, pill: 'burned on Arc', pillIcon: 'flame' })
