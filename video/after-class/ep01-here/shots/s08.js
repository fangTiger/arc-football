// 镜号 8：U 老师拿作业本给冒烟的小 402 扇风，回头瞪贩卖机；贩卖机：“规定里没写安慰。”
import { pose, prog } from '../../src/core.js'
import { actor, prop, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const bot = actor(S, 'bot402', 230)
  const U = actor(S, 'U', 300)
  const book = prop(S, P.notebook(120), 7)
  const vend = actor(S, 'vendo', 440)
  vend.overlay('face', 'vendFace', P.face.flat())
  vend.overlay('glass', 'vendGlass', P.pizza(120).outerHTML, 'background:rgba(191,233,255,.16);border-radius:12%')
  return (lt, t) => {
    bot.update(t, { x: 440, y: GROUND }, 'crash')
    const turn = prog(lt, .85, .25)
    U.update(t, { x: 820, y: GROUND, r: turn * 4 }, lt > .85 ? 'surprised' : 'idle')
    // 扇风：作业本来回摆，回头瞪的时候停下
    const fan = (1 - turn) * Math.sin(lt * 18) * 22
    pose(book, { x: 640, y: 720, r: -20 + fan, o: 1 }, 'c')
    vend.update(t, { x: 1420, y: GROUND })
  }
}
