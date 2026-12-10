// 镜号 16 闪电登场：名牌被它带的风截断；章没盖在机器上，盖在了路线上的橙叔脑门上，一口披萨落进小 402 嘴里；
// 橙叔用袖子擦、舔手指擦、掏橡皮擦，章纹丝不动。【字】盖了章就算数，改不了
import { pose, show, prog, bump, shake, lerp, L, frag } from '../../src/core.js'
import { actor, prop, nameCard, egg, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const bot = actor(S, 'bot402', 230)
  const bite = prop(S, P.pizza(70), 8)
  const B = actor(S, 'uncleb', 350)
  const st = prop(S, P.stamp(84), 9)
  const zap = actor(S, 'zap', 320, { z: 10 })
  const wind = prop(S, frag('<svg width="1920" height="300" viewBox="0 0 1920 300"><g stroke="#bff4ff" stroke-width="8" stroke-linecap="round" opacity=".7"><path d="M0 80 H1920"/><path d="M200 160 H1700"/><path d="M0 240 H1500"/></g></svg>'), 9)
  const eraser = prop(S, frag('<div style="width:90px;height:50px;border-radius:10px;background:linear-gradient(90deg,#ff8fb1 50%,#4f95f5 50%)"></div>'), 10)
  const tag = prop(S, P.sticker(L('盖了章就算数，改不了', 'Stamped means done. No undo.'), { bg: '#3ccf6e', rot: -2, fs: 54 }), 16)
  const eg = egg(S, L('Arc 上：不到 1 秒', 'On Arc: under 1 second'), 0)
  const card = nameCard(S, 'zap', .15, Infinity, 70, 70)
  const cardEl = S.root.querySelectorAll('.namecard')[0]
  const RUN = .45, HIT = .72
  return (lt, t) => {
    // 闪电横穿：0.45 → 1.05 从左冲到右
    const run = prog(lt, RUN, .6)
    zap.update(t, { x: lerp(-300, 2300, run), y: GROUND - 30, r: 8, o: run > 0 && run < 1 ? 1 : 0 })
    pose(wind, { x: 960, y: 620, o: bump(lt, RUN, .9) * .8, sx: 1 }, 'c')
    // 橙叔：被盖章一愣 → 擦三下（袖子、舔手指、橡皮），章还在
    const rub = lt > 2.4 && lt < 5.4
    const bx = 1150
    B.update(t, { x: bx, y: GROUND, r: shake(lt, HIT, 5, .4) + (rub ? Math.sin(lt * 20) * 2 : 0) })
    const face = { x: bx + 4, y: GROUND - 190 }
    pose(st, { x: face.x, y: face.y, r: -12, s: lt < HIT ? 0 : lerp(1.6, 1, prog(lt, HIT, .12)), o: lt < HIT ? 0 : 1 }, 'c')
    const er = lt > 4.3 && lt < 5.4
    pose(eraser, { x: face.x + Math.sin(lt * 22) * 40, y: face.y + 10, r: 20, o: er ? 1 : 0 }, 'c')
    // 一口披萨落进小 402 嘴里
    const fk = prog(lt, HIT + .1, .5)
    pose(bite, { x: 520, y: lerp(300, GROUND - 200, fk), r: fk * 200, o: fk > 0 && fk < 1 ? 1 : 0 }, 'c')
    bot.update(t, { x: 520, y: GROUND - bump(lt, HIT + .6, .35) * 30 }, lt > HIT + .55 ? 'happy' : 'idle')
    // 名牌被风吹歪
    card(lt)
    if (lt > RUN) cardEl.style.transform += ` rotate(${shake(lt, RUN + .3, 10, 1.2, 20)}deg) translateX(${bump(lt, RUN + .3, .5) * 40}px)`
    show(tag, lt, 5.1, Infinity, { base: { x: 960, y: 300 } })
    eg(lt)
  }
}
