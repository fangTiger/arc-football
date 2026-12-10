// 镜号 10：橙叔一抖卷轴“1997 · 网络规矩大全”，卷轴收不住滚过整条街，撞翻远处的垃圾桶
import { pose, prog, easeOut, shake } from '../../src/core.js'
import { actor, prop, egg, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const can = prop(S, P.trashcan(), 3)
  const B = actor(S, 'uncleb', 330)
  const sc = prop(S, P.scroll(), 6)
  const paper = sc.querySelector('.scroll-paper')
  const eg = egg(S, 'RFC 2068', .5)
  const HIT = 2.4
  return (lt, t) => {
    B.update(t, { x: 300, y: GROUND, r: shake(lt, .3, 4, .4) })
    // 卷轴越拉越长，一路滚出画面
    const w = 80 + easeOut(prog(lt, .3, 2.2)) * 1700
    paper.style.width = w + 'px'
    pose(sc, { x: 400, y: 790, o: 1 }, 'tl')
    // 垃圾桶被撞翻，盖子飞出去
    const k = prog(lt, HIT, .35)
    pose(can, { x: 1760, y: GROUND + 10, r: k * 78 + shake(lt, HIT, 4, .5), o: 1 }, 'bc')
    can.querySelector('.lid').setAttribute('transform', `translate(${k * 90} ${-Math.sin(k * Math.PI) * 120 + k * 60}) rotate(${k * 160} 60 16)`)
    eg(lt)
  }
}
