// 镜号 19：小 402 摊开小手要找零，贩卖机面无表情：“找零 $0.002。规定里没写找零。”
import { pose, prog, bump, frag } from '../../src/core.js'
import { actor, prop, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const bot = actor(S, 'bot402', 280)
  const palm = prop(S, frag('<svg width="120" height="70" viewBox="0 0 120 70"><ellipse cx="60" cy="40" rx="54" ry="26" fill="#eef2fa"/><path d="M20 30 Q60 60 100 30" stroke="#c4cfe2" stroke-width="5" fill="none"/></svg>'), 8)
  const vend = actor(S, 'vendo', 470)
  vend.overlay('glass', 'vendGlass', P.pizza(130).outerHTML, 'background:rgba(191,233,255,.16);border-radius:12%')
  return (lt, t) => {
    const reach = prog(lt, .2, .4)
    bot.update(t, { x: 760, y: GROUND, r: reach * 7 }, 'idle')
    pose(palm, { x: 930, y: GROUND - 190 + Math.sin(lt * 6) * 4, o: reach }, 'c')
    const blink = lt > S.end(0, .2) && lt < S.end(0, .38)
    vend.overlay('face', 'vendFace', blink ? P.face.blink() : P.face.flat())
    vend.update(t, { x: 1380, y: GROUND })
  }
}
