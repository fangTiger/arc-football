// 镜号 23：橙叔满脸章，深吸一口气准备讲古：“想当年，转一笔账要等——”一个章正盖在他嘴上：“唔唔！”
import { pose, prog, bump, lerp, shake, frag } from '../../src/core.js'
import { actor, prop, P } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const B = actor(S, 'uncleb', 640)
  const spots = Array.from({ length: 12 }, (_, i) => [Math.sin(i * 2.4) * 190, Math.cos(i * 1.7) * 120 - 60, (i * 37) % 60 - 30])
  const stamps = spots.map(() => prop(S, P.stamp(90), 9))
  const mouth = prop(S, P.stamp(190), 10)
  const blur = prop(S, frag('<svg width="1920" height="260" viewBox="0 0 1920 260"><g stroke="#bff4ff" stroke-width="14" stroke-linecap="round" opacity=".75"><path d="M0 60 H1920"/><path d="M0 140 H1920"/><path d="M0 210 H1920"/></g></svg>'), 11)
  const SLAM = S.end(0, -.05)
  return (lt, t) => {
    const inhale = bump(lt, .2, .8)
    B.update(t, { x: 960, y: 1010, sy: 1 + inhale * .05, sx: 1 + inhale * .03, r: shake(lt, SLAM, 5, .5) })
    stamps.forEach((s, i) => { const [dx, dy, r] = spots[i]; pose(s, { x: 960 + dx, y: 600 + dy * .8, r, o: 1 }, 'c') })
    pose(mouth, { x: 960, y: 770, r: -10, s: lt < SLAM ? 0 : lerp(1.8, 1, prog(lt, SLAM, .12)), o: lt < SLAM ? 0 : 1 }, 'c')
    pose(blur, { x: 960, y: 720, o: bump(lt, SLAM - .15, .4) }, 'c')
  }
}
