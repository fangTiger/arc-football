// 开头 3 秒：公布第 12 集答案 B（利用率上升，借款利率上升）
import { answerScene } from '../../src/common.js'
export const build = (root, cast) => answerScene(root, cast, { q: 'When a pool’s utilization goes up, what happens to the borrowing rate?', options: ['It goes down', 'It goes up', 'It stays the same'], right: 1, pill: 'tighter money = higher rate', pillIcon: 'flame' })
