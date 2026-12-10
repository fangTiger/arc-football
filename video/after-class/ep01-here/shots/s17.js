// 镜号 17 快剪：投币 → 402 → 投币 → 章 → 一口，越来越快；计数器 1 → 167。橙叔从躲闪到认命，干脆把脸伸过去；
// 闪电顺手把 U 老师的作业也全盖了，“全对”，U 老师耸肩
import { pose, show, prog, bump, easeIn, lerp, h, L } from '../../src/core.js'
import { actor, prop, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const cnt = prop(S, P.counter(L('买了几口', 'Bites bought')), 12)
  const num = cnt.querySelector('.cn-n')
  const bot = actor(S, 'bot402', 220)
  const B = actor(S, 'uncleb', 340)
  const U = actor(S, 'U', 260)
  const book = prop(S, P.notebook(180), 7)
  const marks = book.querySelector('.nb-marks')
  const zap = actor(S, 'zap', 220, { z: 10 })
  // 橙叔脸上的章：预先放好位置，按计数逐个出现
  const spots = Array.from({ length: 22 }, (_, i) => [Math.sin(i * 2.4) * 110, Math.cos(i * 1.7) * 90 - 10, (i * 37) % 60 - 30])
  const stamps = spots.map(() => prop(S, P.stamp(64), 9))
  const bookStamps = Array.from({ length: 9 }, (_, i) => { const s = P.stamp(46); s.style.position = 'absolute'; s.style.left = (i % 3) * 52 + 'px'; s.style.top = Math.floor(i / 3) * 56 + 'px'; marks.append(s); return s })
  const ok = prop(S, h('div', { style: { font: '900 110px var(--cn)', color: '#e23c3c', transform: 'rotate(-12deg)', textShadow: '0 4px 0 #fff' } }, L('全对', 'A+')), 11)
  const END = 6.8
  return (lt, t) => {
    const k = easeIn(prog(lt, .2, END - .2))
    const n = Math.round(1 + 166 * k)
    num.textContent = n
    pose(cnt, { x: 1560, y: 200, s: 1 + bump((n % 7) / 7, 0, .3) * .05, o: 1 }, 'c')
    // 每一口小 402 都嚼一下
    const chew = Math.abs(Math.sin(n * 1.3))
    bot.update(t, { x: 460, y: GROUND - chew * 16 }, 'happy')
    // 闪电来回穿梭：越来越快
    const lap = (lt * lerp(1.2, 4, k)) % 1
    zap.update(t, { x: lerp(-200, 2120, lap), y: GROUND - 40, r: 8, o: lt < END ? 1 : 0 })
    // 橙叔：前半段躲（左右晃），后半段认命把脸伸过去
    const give = prog(lt, 3.5, .8)
    B.update(t, { x: 1080, y: GROUND, r: lerp(Math.sin(lt * 9) * 9, -12, give), dx: give * -30 })
    stamps.forEach((s, i) => {
      const on = k * stamps.length > i
      const [dx, dy, r] = spots[i]
      pose(s, { x: 1080 - give * 50 + dx, y: GROUND - 230 + dy, r, o: on ? 1 : 0, s: on ? 1 : 0 }, 'c')
    })
    // U 老师和作业本
    U.update(t, { x: 1650, y: GROUND - bump(lt, 7.2, .4) * 26 }, 'idle')
    pose(book, { x: 1500, y: GROUND - 120, r: -8, o: 1 }, 'c')
    bookStamps.forEach((s, i) => { s.style.opacity = k * 12 > i ? 1 : 0 })
    show(ok, lt, 6.4, Infinity, { base: { x: 1500, y: GROUND - 300 } })
  }
}
