// 镜号 21 反转：贩卖机屏幕特写，平眼眨了一下，停顿一拍：“……到？”（全片最大笑点）
import { prog } from '../../src/core.js'
import { actor, P } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const vend = actor(S, 'vendo', 1100)
  return (lt, t) => {
    const blink = (lt > 1.05 && lt < 1.2) || (lt > S.end(0, .5) && lt < S.end(0, .62))
    vend.overlay('face', 'vendFace', blink ? P.face.blink() : P.face.flat())
    // 慢慢推近
    vend.update(t, { x: 960, y: 1700, s: 1 + prog(lt, 0, S.dur) * .06 })
  }
}
