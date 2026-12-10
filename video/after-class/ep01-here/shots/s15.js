// 镜号 15：小 402 站在两个按钮中间：看“整块 $1.00”吓一跳，看“每口 $0.006”两眼放光，选了按口买；
// 贩卖机报“402”，它张嘴要喊“到”，硬憋回去，改成投币，冲镜头挑眉
import { pose, show, prog, bump, shake, lerp, frag } from '../../src/core.js'
import { actor, prop, bubbleFor, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const board = prop(S, P.priceBoard(), 4)
  const bot = actor(S, 'bot402', 280, { z: 6 })
  const vend = actor(S, 'vendo', 440, { z: 3 })
  vend.overlay('glass', 'vendGlass', P.pizza(120).outerHTML, 'background:rgba(191,233,255,.16);border-radius:12%')
  const c = prop(S, P.coin(56), 8)
  const shock = prop(S, frag('<div style="font-size:90px">😱</div>'), 9), love = prop(S, frag('<div style="font-size:90px">😍</div>'), 9)
  const bub = bubbleFor(S, 0, 420, 170, { fs: 50 })
  const PRESS = 2.6, COIN = S.end(2, .5)
  return (lt, t) => {
    const p = bump(lt, PRESS, .3)
    board.lastChild.style.transform = `scale(${1 - p * .08})`; board.lastChild.style.filter = `brightness(${1 + p * .5})`
    show(board, lt, -1, Infinity, { base: { x: 780, y: 400, s: 1.15 } })
    // 0.4 看整块（吓）→ 1.4 看每口（星星眼）→ 2.6 拍下去
    const look = lt < 1.4 ? 'shock' : lt < 2.9 ? 'love' : 'normal'
    bot.overlay('face', 'botFace', look === 'love' ? P.face.stars() : '')
    const swallowed = lt > S.end(2) && lt < COIN
    const st = { x: 780, y: GROUND - bump(lt, PRESS - .1, .35) * 60, r: shake(lt, .45, 6, .5), sx: swallowed ? 1.1 : 1, sy: swallowed ? .93 : 1 }
    bot.update(t, st, look === 'shock' ? 'confused' : lt > S.cue(2) && lt < S.end(2) ? 'happy' : 'idle')
    show(shock, lt, .4, 1.4, { base: { x: 1100, y: 340 } })
    show(love, lt, 1.4, 2.7, { base: { x: 1100, y: 465 } })
    const on402 = lt > S.cue(1, -.05) && lt < S.end(1, .5)
    vend.overlay('face', 'vendFace', on402 ? P.face.red402() : P.face.flat())
    vend.update(t, { x: 1520, y: GROUND })
    // 投币：硬币从小 402 手里飞进投币口
    const ck = prog(lt, COIN, .5)
    pose(c, { x: lerp(900, 1600, ck), y: lerp(780, 660, ck) - Math.sin(ck * Math.PI) * 160, r: ck * 540, o: ck > 0 && ck < 1 ? 1 : 0 }, 'c')
    bub(lt)
  }
}
