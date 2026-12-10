// 镜号 25 彩蛋：窜天猴冲进来摆造型，撕掉头顶的便签贴上“404”：“改名啦！叫我 404！”原地爆炸，烟散了只剩牌子“404 · 查无此猴”
import { pose, show, prog, bump, lerp, easeOut, shake, h, L } from '../../src/core.js'
import { actor, prop, nameCard, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const M = actor(S, 'moonie', 330)
  const note = prop(S, h('div', { style: { background: '#fff59a', color: '#2b2340', font: '900 46px var(--num)', padding: '6px 18px', borderRadius: '6px', boxShadow: '0 4px 10px rgba(0,0,0,.35)' } }, '404'), 8)
  const bm = prop(S, P.boom(760), 12)
  const flash = prop(S, h('div', { style: { position: 'absolute', width: '1920px', height: '1080px', background: '#fff' } }), 13)
  const sm = prop(S, P.smoke(420), 11)
  const sg = prop(S, P.sign(L('404 · 查无此猴', '404: Moonie Not Found'), L('Moonie Not Found', '')), 9)
  const card = nameCard(S, 'moonie', .5, S.end(0, .1), 70, 70)
  const BOOM = S.end(0, .25)
  return (lt, t) => {
    const fly = easeOut(prog(lt, 0, .7))
    const gone = lt > BOOM
    M.update(t, { x: 960, y: lerp(1500, GROUND, fly) + Math.sin(lt * 7) * 8, r: shake(lt, BOOM - .4, 6, .4, 60), o: gone ? 0 : 1 })
    // 0.9 秒贴上新名字
    pose(note, { x: 1040, y: GROUND - 380, r: 10, s: lerp(1.8, 1, prog(lt, .9, .15)), o: lt > .9 && !gone ? 1 : 0 }, 'c')
    pose(bm, { x: 960, y: 640, s: easeOut(prog(lt, BOOM, .3)) * 1.2, r: Math.sin(lt * 6) * 6, o: 1 - prog(lt, BOOM + .5, .4) }, 'c')
    flash.style.left = '0px'; flash.style.top = '0px'; flash.style.opacity = bump(lt, BOOM - .02, .18)
    pose(sm, { x: 960, y: 640, s: 1 + prog(lt, BOOM, 2) * .5, o: prog(lt, BOOM + .2, .2) * (1 - prog(lt, BOOM + 1.4, .8)) }, 'c')
    show(sg, lt, BOOM + .9, Infinity, { base: { x: 960, y: 760, r: -4 } })
    card(lt)
  }
}
