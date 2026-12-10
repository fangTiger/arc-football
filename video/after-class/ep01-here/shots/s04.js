// 镜号 4：小 402 饿得只剩 3% 电，肚子叫是一段电子小调
import { K, show, shake, bump, prog, L } from '../../src/core.js'
import { actor, prop, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const bot = actor(S, 'bot402', 380)
  const notes = prop(S, P.notes(), 9)
  const tag = prop(S, P.sticker(L('饿得只剩 3% 电', '3% battery. 100% hungry.'), { rot: 3 }), 16)
  return (lt, t) => {
    bot.overlay('face', 'botFace', P.face.battery(.06 + .04 * (Math.sin(lt * 9) > 0 ? 1 : 0)))
    const st = K([[0, { x: 820, y: GROUND + 40, r: 0 }], [.4, { r: -3 }], [1.6, { r: 4 }], [3, { r: -2 }]], lt)
    st.r += shake(lt, .5, 5, .9) + shake(lt, 1.5, 4, .8)
    st.sy = 1 - bump(lt, .5, .3) * .07 - bump(lt, 1.5, .3) * .05
    bot.update(t, st, 'idle')
    const n = prog(lt, .5, 1.8)
    show(notes, lt, .5, 2.4, { anim: 'fade', base: { x: 1080 + n * 80, y: 700 - n * 140, r: Math.sin(lt * 8) * 8 } })
    show(tag, lt, .95, Infinity, { base: { x: 1330, y: 360 } })
  }
}
