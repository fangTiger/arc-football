// 镜号 18：小 402 满足地拍拍肚子；一张长长的小票打印出来拖到地上：“共付 $1.002｜买整块只要 $1.00”，它愣住
import { pose, show, prog, bump, easeOut, lerp, L } from '../../src/core.js'
import { actor, prop, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const bot = actor(S, 'bot402', 300)
  const rc = prop(S, P.receipt([
    [L('小票', 'RECEIPT'), 'dim'], [L('每口 $0.006', 'Per bite $0.006')], [L('× 167 口', '× 167 bites')], ['────────'],
    [L('共付 $1.002', 'TOTAL $1.002'), 'big'], [L('买整块只要 $1.00', 'Whole slice: $1.00'), 'dim'], [L('谢谢惠顾', 'Thank you!'), 'dim']]), 8)
  const tag = prop(S, P.sticker(L('吃的不是披萨，是寂寞', 'Math: 1. Robot: 0.'), { bg: '#2b2340', color: '#ffd23f', rot: 3, fs: 60 }), 16)
  const LOOK = 3.0
  return (lt, t) => {
    const pat = lt < 1.3
    bot.update(t, { x: 620, y: GROUND - (pat ? bump(lt % .45, 0, .45) * 20 : 0), r: lt > LOOK ? 0 : Math.sin(lt * 5) * 3 }, lt < LOOK ? 'happy' : 'confused')
    // 小票从画面上方“滋滋滋”地打下来
    const pk = easeOut(prog(lt, 1.3, 1.7))
    pose(rc, { x: 1180, y: lerp(-620, 120, pk), r: 2, o: 1 }, 'tl')
    show(tag, lt, 3.7, Infinity, { base: { x: 700, y: 300 } })
  }
}
