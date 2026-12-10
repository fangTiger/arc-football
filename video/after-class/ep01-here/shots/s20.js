// 镜号 20 反转：西部片对决。小 402 刚开始冒烟……烟停了，眯眼，屏幕“咔”地变成“402”，抬手一指；一粒披萨渣当风滚草滚过
import { pose, prog, bump, lerp, frag } from '../../src/core.js'
import { actor, prop, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('west'))
  const bot = actor(S, 'bot402', 300)
  const sm = prop(S, P.smoke(200), 7)
  const vend = actor(S, 'vendo', 440)
  vend.overlay('face', 'vendFace', P.face.flat())
  const crumb = prop(S, P.crumb(110), 8)
  const arrow = prop(S, frag('<svg width="200" height="60" viewBox="0 0 200 60"><path d="M0 30 H170" stroke="#fff" stroke-width="12" stroke-linecap="round"/><path d="M150 8 L196 30 L150 52Z" fill="#fff"/></svg>'), 8)
  const wind = prop(S, frag('<svg width="1920" height="200" viewBox="0 0 1920 200"><g stroke="#ffe2c4" stroke-width="5" stroke-linecap="round" opacity=".5"><path d="M100 40 H700"/><path d="M900 120 H1700"/><path d="M300 180 H1100"/></g></svg>'), 6)
  return (lt, t) => {
    const smoking = 1 - prog(lt, 1.0, .4)
    const squint = lt > 1.9
    bot.overlay('face', 'botFace', squint ? P.face.squint402() : '')
    bot.update(t, { x: 420, y: GROUND, r: lt > 2.4 ? 5 : 0, s: 1 + bump(lt, 1.9, .25) * .05 }, squint ? 'idle' : 'confused')
    pose(sm, { x: 470, y: GROUND - 420 - (lt * 40) % 40, o: smoking * .9 }, 'c')
    pose(arrow, { x: 700, y: GROUND - 200, o: prog(lt, 2.4, .2), s: lerp(.6, 1, prog(lt, 2.4, .2)) }, 'c')
    vend.update(t, { x: 1500, y: GROUND })
    const ck = prog(lt, 2.6, 3.2)
    pose(crumb, { x: lerp(1950, -100, ck), y: GROUND + 40 - Math.abs(Math.sin(ck * 14)) * 60, r: -ck * 1080, o: 1 }, 'c')
    pose(wind, { x: 960 + ((lt * 300) % 400) - 200, y: 520, o: 1 }, 'c')
  }
}
