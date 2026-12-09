// 开头 3 秒：公布第 10 集答案 B（用不到的授权把额度改回 0）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'What should you do with an approval you no longer need?', options: ['Leave it', 'Set it to zero', 'Make it unlimited'], right: 1, pill: 'set it back to zero = revoke', pillIcon: 'undo' })
