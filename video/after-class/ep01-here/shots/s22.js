// 镜号 22 反转：贩卖机屏幕闪过那扇门的图案“402 → 掏钱”，取物口吐出 0.002，小 402 高高举起硬币；
// 贩卖机螺旋眼冒烟——最死板的角色第一次冒烟；闪电冲进来，又一个章盖在橙叔脸上
import { pose, prog, bump, lerp, shake } from '../../src/core.js'
import { actor, prop, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const bot = actor(S, 'bot402', 250)
  const c = prop(S, P.coin(64), 8)
  const vend = actor(S, 'vendo', 470)
  vend.overlay('glass', 'vendGlass', P.pizza(130).outerHTML, 'background:rgba(191,233,255,.16);border-radius:12%')
  const sm = prop(S, P.smoke(220), 9)
  const B = actor(S, 'uncleb', 300)
  const stampsB = Array.from({ length: 6 }, (_, i) => prop(S, P.stamp(54), 9))
  const zap = actor(S, 'zap', 280, { z: 10 })
  const SPIT = S.cue(0) + (S.end(0) - S.cue(0)) * .62, FRY = S.end(0, .15), ZAP = S.cue(1, -.35)
  return (lt, t) => {
    const flash = lt > .2 && lt < SPIT ? (Math.floor(lt * 2.5) % 2 ? P.face.door() : P.face.flat()) : lt > FRY ? P.face.spiral() : P.face.flat()
    vend.overlay('face', 'vendFace', flash)
    vend.update(t, { x: 1080, y: GROUND, r: lt > FRY ? shake(lt, FRY, 3, 2, 30) : 0 })
    pose(sm, { x: 1180, y: 380 - ((lt - FRY) * 50) % 30, o: prog(lt, FRY, .4) }, 'c')
    // 吐币：从取物口弹出，落到小 402 手里，举高
    const ck = prog(lt, SPIT, .6)
    const held = lt > SPIT + .6
    pose(c, held ? { x: 540, y: GROUND - 380 + Math.sin(lt * 6) * 6, o: 1 } : { x: lerp(1010, 560, ck), y: lerp(880, GROUND - 330, ck) - Math.sin(ck * Math.PI) * 220, r: ck * 720, o: ck > 0 ? 1 : 0 }, 'c')
    bot.update(t, { x: 540, y: GROUND - bump(lt, SPIT + .6, .4) * 50 }, held ? 'happy' : 'idle')
    // 橙叔在右边角落，闪电一过，脸上又多一个章
    B.update(t, { x: 1720, y: GROUND, r: shake(lt, ZAP + .3, 4, .4) })
    stampsB.forEach((s, i) => pose(s, { x: 1700 + Math.sin(i * 2.1) * 60, y: GROUND - 190 + Math.cos(i * 1.6) * 50, r: i * 20, o: i < 5 || lt > ZAP + .3 ? 1 : 0 }, 'c'))
    const run = prog(lt, ZAP, .55)
    zap.update(t, { x: lerp(-300, 2300, run), y: GROUND - 30, r: 8, o: run > 0 && run < 1 ? 1 : 0 })
  }
}
