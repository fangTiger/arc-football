// 镜号 7：胸牌上的 #402 变成一张账单；小 402 眼睛转圈、冒烟，头顶弹出“402 已停止工作”
import { show, shake, L } from '../../src/core.js'
import { actor, prop, bubbleFor, P } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const bot = actor(S, 'bot402', 520)
  const err = prop(S, P.errWin(L('“402”已停止工作', '"402" has stopped working')), 18)
  const bub = bubbleFor(S, 0, 470, 330, { tail: 'right', fs: 48 })
  return (lt, t) => {
    bot.overlay('badge', [24, 74, 52, 15], lt > .3 ? P.badgeBill() : '', 'transform:rotate(-6deg)')
    const crash = lt > 1.0
    bot.update(t, { x: 1000, y: 1060, r: shake(lt, .3, 3, .4) + shake(lt, 1.0, 6, .6) }, crash ? 'crash' : 'confused')
    show(err, lt, 1.25, Infinity, { base: { x: 1500, y: 280 } })
    bub(lt)
  }
}
