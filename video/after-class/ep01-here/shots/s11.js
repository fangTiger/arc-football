// 镜号 11：U 老师眯眼：“1997 年？您在场？”橙叔挺胸：“那当然！”……又泄气：“听人说的。”一声蟋蟀叫
import { pose, prog, bump, lerp } from '../../src/core.js'
import { actor, prop, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const U = actor(S, 'U', 320)
  const B = actor(S, 'uncleb', 350)
  const cricket = prop(S, P.notes(), 9); cricket.textContent = '🦗 …'
  return (lt, t) => {
    U.update(t, { x: 620, y: GROUND, r: bump(lt, S.cue(0), .4) * 4 }, lt < S.end(0) ? 'explain' : 'idle')
    // “那当然！”挺胸 → “……听人说的。”泄气
    const a = S.cue(1), mid = lerp(S.cue(1), S.end(1), .45)
    const puff = prog(lt, a, .2) * (1 - prog(lt, mid, .3))
    const sag = prog(lt, mid, .35)
    B.update(t, { x: 1300, y: GROUND, sy: 1 + puff * .1 - sag * .06, sx: 1 + puff * .05, r: sag * 5 })
    pose(cricket, { x: 960, y: 780, o: prog(lt, S.end(1, .1), .2), s: .8 }, 'c')
  }
}
