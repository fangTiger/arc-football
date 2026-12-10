// 镜号 2：小 402 靠在贩卖机旁的价签上臭美，屁股压到“每口”按钮 → 屏幕跳 402 → 立正喊“到！” → “不是叫你。”
import { K, show, prog, bump, shake } from '../../src/core.js'
import { AREA } from '../../src/cast.js'
import { actor, prop, nameCard, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const vend = actor(S, 'vendo', 440, { z: 3 })
  const board = prop(S, P.priceBoard(), 4)
  const bot = actor(S, 'bot402', 250, { z: 6 })
  vend.overlay('glass', 'vendGlass', P.pizza(120).outerHTML, 'background:rgba(191,233,255,.16);border-radius:12%')
  const card = nameCard(S, 'vendo', S.cue(1, .5), Infinity, 1080, 70)
  const press = .95
  return (lt, t) => {
    vend.overlay('face', 'vendFace', lt > press ? P.face.red402() : P.face.flat())
    vend.update(t, { x: 1330, y: GROUND })
    // 价签贴在贩卖机左侧；被压时“每口”按钮往里一缩
    const p = bump(lt, press, .3)
    board.lastChild.style.transform = `scale(${1 - p * .08})`; board.lastChild.style.filter = `brightness(${1 + p * .4})`
    show(board, lt, -1, Infinity, { base: { x: 900, y: 760 } })
    const hop = bump(lt, press + .05, .5) * 150
    const st = K([[0, { x: 520, r: 0 }], [.3, { x: 520 }], [.9, { x: 640, r: 9 }], [1.0, { x: 600, r: -6 }], [1.5, { x: 560, r: 0 }]], lt)
    st.y = GROUND - hop; st.r += shake(lt, press + .05, 6, .5)
    let mood = lt < press ? 'happy' : lt < 1.6 ? 'confused' : lt < S.end(0, .3) ? 'happy' : 'idle'
    st.sy = lt > S.cue(0) && lt < S.end(0) ? 1.06 : 1
    bot.update(t, st, mood)
    card(lt)
  }
}
