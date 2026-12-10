// 第 1 集镜头共用：放演员、放道具、名牌、气泡、彩蛋小字
import { Actor } from '../../src/cast.js'
import { show, L } from '../../src/core.js'
import * as P from '../../src/props.js'

export const GROUND = 930 // 角色脚底的默认高度
export const NAMES = {
  bot402: [L('小 402 · AI 跑腿机器人', '402 · AI errand bot'), L('会自己掏钱的那种（它自己还不知道）', "The kind that pays for stuff. (It doesn't know that yet.)"), ''],
  vendo: [L('贩卖机 · 死脑筋售货机', 'Vendo · By-the-book vending machine'), L('规定里没写的，一律不办', "If it's not in the rules, it's not happening."), L('智能合约', 'smart contract')],
  U: [L('U 老师 · 数字版一美元', 'Prof. U · A digital dollar'), L('城里唯一的正常人', 'The only sane one in town.'), 'USDC'],
  uncleb: [L('橙叔 · 比特币大爷', 'Uncle B · Grandpa Bitcoin'), L('自称啥都见过', "Claims he's seen it all."), ''],
  zap: [L('闪电 · 快递小哥', 'Zap · Delivery guy'), L('盖章比你说话还——', 'Stamps faster than you can fin—'), ''],
  moonie: [L('窜天猴 · 网红小火箭', 'Moonie · Influencer rocket'), L('天天改名，从不长记性', 'New name every day. Never learns.'), ''],
}
export function actor(S, who, size, opts) { const a = new Actor(who, size, opts); S.add(a.el); return a }
/** 放一个道具节点（绝对定位），z 为层级 */
export function prop(S, node, z = 5) { node.classList.add('p'); node.style.zIndex = z; S.add(node); return node }
/** 名牌：返回 update(lt)，在 at 弹出、out 收起；x/y 为左上角 */
export function nameCard(S, who, at, out, x = 70, y = 70) {
  const [n, l, e] = NAMES[who]
  const el = prop(S, P.nameCard(n, l, e), 20)
  return lt => show(el, lt, at, out, { base: { x, y, r: -2 }, anchor: 'tl' })
}
/** 气泡：第 i 句期间显示 */
export function bubbleFor(S, i, x, y, opts) {
  const el = prop(S, P.bubble(S.lines[i].text, opts), 15)
  return lt => show(el, lt, S.cue(i, -.12), S.end(i, .2), { base: { x, y } })
}
/** 角落彩蛋小字：统一放右上角（署名下面） */
export function egg(S, text, at = 0) {
  const el = prop(S, P.egg(text), 19)
  return lt => show(el, lt, at, Infinity, { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
}
export { P }
