// 镜号 5：不给钱直接拍“每口”→ 贩卖机报“402”→ 小 402 立正喊到；来回三次，一次比一次响，最后踮脚破音
import { K, show, bump, shake, prog, L } from '../../src/core.js'
import { actor, prop, egg, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const vend = actor(S, 'vendo', 470, { z: 3 })
  vend.overlay('glass', 'vendGlass', P.pizza(130).outerHTML, 'background:rgba(191,233,255,.16);border-radius:12%')
  const board = prop(S, P.priceBoard(), 4)
  const bot = actor(S, 'bot402', 230, { z: 6 })
  const eg = egg(S, L('0.006：真实的机器付款中位数，2026-11 实测', '$0.006: real median robot payment, Nov 2026'), .6)
  // 每次报 402 之前，小 402 先蹦起来拍一下“每口”
  const slaps = [S.cue(0, -.35), S.cue(2, -.3), S.cue(4, -.3)]
  const says = [0, 2, 4].map(i => [S.cue(i), S.end(i, .5)])
  const shouts = [1, 3, 5].map(i => S.cue(i))
  return (lt, t) => {
    const on402 = says.some(([a, b]) => lt >= a - .05 && lt < b)
    vend.overlay('face', 'vendFace', on402 ? P.face.red402() : P.face.flat())
    vend.update(t, { x: 1340, y: GROUND })
    const p = Math.max(...slaps.map(s => bump(lt, s, .25)))
    board.lastChild.style.transform = `scale(${1 - p * .08})`; board.lastChild.style.filter = `brightness(${1 + p * .5})`
    show(board, lt, -1, Infinity, { base: { x: 900, y: 690 } })
    // 喊到：一次比一次跳得高，第三次踮脚拉长 + 破音抖动
    let hop = 0, sy = 1, r = 0
    slaps.forEach(s => { hop += bump(lt, s - .1, .35) * 60 })
    shouts.forEach((s, k) => { hop += bump(lt, s - .05, .45) * (50 + k * 45) })
    const last = shouts[2]
    if (lt > last - .05) { sy = 1 + .22 * Math.min(1, prog(lt, last - .05, .15)) * (1 - prog(lt, last + 1.2, .3)); r = shake(lt, last + .1, 7, 1.0, 50) }
    const scale = lt > shouts[1] ? 1.06 : 1
    const mood = shouts.some(s => lt > s - .05 && lt < s + .8) ? 'happy' : (lt > last + 1.0 ? 'confused' : 'idle')
    bot.update(t, { x: 560, y: GROUND - hop, sy, r, s: scale }, mood)
    eg(lt)
  }
}
