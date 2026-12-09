// 开头 3 秒：公布第 8 集答案 B（StableFX 双方都交付后才结算）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'In StableFX, when does a trade settle?', options: ['When one side pays', 'When both sides have paid in', 'When the bank opens'], right: 1, pill: 'only when both sides have paid in', pillIcon: 'lock' })
