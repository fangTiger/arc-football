// 镜号 3 片头：黑板上写片名“到！”，一个红色“402”章“咚”地盖上去
import { show, prog, lerp, back, easeOut, h, L } from '../../src/core.js'
import { prop, P } from './kit.js'

export function build(S) {
  S.add(P.bg('board'))
  const title = L('《到！》', '"Here!"')
  const tEl = h('div.chalk-t', {}, title)
  const board = prop(S, h('div.board', {}, h('div.chalk-k', {}, L('下课以后 · 第 1 集', 'After Class · Ep. 1')), tEl, h('div.chalk-e', {}, L('After Class', ''))), 3)
  board.style.left = '260px'; board.style.top = '140px'
  const st = prop(S, h('div.redstamp', {}, '402'), 10)
  return lt => {
    // 粉笔字从左往右“写”出来
    const w = easeOut(prog(lt, .15, 1.0))
    tEl.style.clipPath = `inset(0 ${(1 - w) * 100}% 0 0)`
    const k = prog(lt, 1.25, .18)
    show(st, lt, 1.25, Infinity, { anim: 'fade', dur: .05, base: { x: 1420, y: 640, r: -14, s: lerp(2.4, 1, back(k)) } })
  }
}
