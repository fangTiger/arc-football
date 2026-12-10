// 镜号 9：橙叔拄拐进来，一屁股坐在冒烟的小 402 旁边，把手伸到烟上烤火；“孩子别哭，你这名字有来头。”
import { K, pose, frag } from '../../src/core.js'
import { actor, prop, nameCard, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const bot = actor(S, 'bot402', 240)
  const B = actor(S, 'uncleb', 340)
  const sparks = prop(S, frag('<svg width="200" height="160" viewBox="0 0 200 160"><g fill="#ffb347"><circle class="a" cx="60" cy="120" r="6"/><circle class="b" cx="110" cy="90" r="5"/><circle class="c" cx="150" cy="130" r="4"/></g></svg>'), 8)
  const card = nameCard(S, 'uncleb', .6, Infinity, 70, 70)
  return (lt, t) => {
    bot.update(t, { x: 700, y: GROUND }, 'crash')
    // 走进来 → 坐下（矮一截）→ 身子前倾烤火，一脸享受
    const b = K([[0, { x: 2150, y: GROUND, r: 0, sy: 1 }], [1.2, { x: 1080 }], [1.5, { y: GROUND + 30, sy: .9, r: -8 }], [3, { r: -5 }], [4.5, { r: -8 }]], lt)
    B.update(t, b)
    const f = (lt * 3) % 1
    sparks.querySelectorAll('circle').forEach((c, i) => { const k = (f + i * .33) % 1; c.setAttribute('transform', `translate(${Math.sin(k * 9 + i) * 10} ${-k * 80})`); c.setAttribute('opacity', (1 - k).toFixed(2)) })
    pose(sparks, { x: 800, y: 560, o: 1 }, 'c')
    card(lt)
  }
}
