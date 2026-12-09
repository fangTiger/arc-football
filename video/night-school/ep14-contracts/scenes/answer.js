// 开头 3 秒：公布第 13 集答案 C（新币名字什么也证明不了）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'On Arc, what does a new coin’s name prove?', options: ['That a company made it', 'That it’s safe', 'Nothing at all'], right: 2, pill: 'check the address, not the name', pillIcon: 'search' })
