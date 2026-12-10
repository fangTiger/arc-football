// 镜号 14：小 402 星星眼浮在半空，背后有光，天使合唱；U 老师面无表情喝茶：“这本来就是你的工作。”合唱戛然而止，“咚”地掉回地上
import { pose, prog, bump, easeOut, easeIn, lerp } from '../../src/core.js'
import { actor, prop, bubbleFor, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const rays = prop(S, P.rays(900), 1)
  const bot = actor(S, 'bot402', 250)
  const notes = prop(S, P.notes(), 9)
  const U = actor(S, 'U', 310)
  const cup = prop(S, P.teacup(100), 7)
  const bub = bubbleFor(S, 0, 760, 300, { fs: 50 })
  return (lt, t) => {
    const cut = S.cue(1, .25)          // U 老师开口后一拍：合唱停，掉下来
    const up = easeOut(prog(lt, 0, .7))
    const fall = easeIn(prog(lt, cut, .25))
    const y = lerp(GROUND, 650, up) + (GROUND - 650) * fall
    const land = bump(lt, cut + .25, .3)
    const floating = lt < cut
    if (floating) bot.overlay('face', 'botFace', P.face.stars())
    else bot.overlay('face', 'botFace', '')
    bot.update(t, { x: 640, y: y + (floating ? Math.sin(lt * 3) * 10 : 0), sy: 1 - land * .18, sx: 1 + land * .12 }, floating ? 'happy' : 'confused')
    pose(rays, { x: 640, y: 520, r: lt * 12, o: floating ? up : 0, s: 1 }, 'c')
    pose(notes, { x: 860, y: 420 + Math.sin(lt * 4) * 14, o: floating ? up : 0 }, 'c')
    U.update(t, { x: 1350, y: GROUND }, 'idle')
    const sip = bump(lt, .6, .6)
    pose(cup, { x: 1170, y: GROUND - 150 - sip * 50, r: -sip * 30, o: 1 }, 'c')
    bub(lt)
  }
}
