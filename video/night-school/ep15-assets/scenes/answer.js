// 开头 3 秒：公布第 14 集答案 A（可升级代理升级后地址不变）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'When an upgradeable proxy is upgraded, what stays the same?', options: ['Its address', 'Its logic', 'Nothing at all'], right: 0, pill: 'same front door, new rooms', pillIcon: 'pin' })
