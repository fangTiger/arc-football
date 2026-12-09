// 小 402 的傻问题：在 A、B、C 三座桥之间来回跑，路线越画越乱 → 老师：用 Gateway，存一次、到处花
import { h, Scene, svgLayer, place, clamp } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'
import { giftCard } from './card-art.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const X = [520, 960, 1400]
  const br = svgLayer(1920, 1080, X.map((x, i) => `<path d="M${x - 160} 430 Q${x} 240 ${x + 160} 430" fill="none" stroke="#3ad6ff" stroke-width="12"/><rect x="${x - 170}" y="422" width="340" height="16" rx="8" fill="#3a4680"/>
    <text x="${x}" y="510" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="40" fill="#f2efe6">Chain ${'ABC'[i]}</text>`).join('') + '<path class="trail" fill="none" stroke="#ff4fa3" stroke-width="5" stroke-dasharray="12 10" opacity=".8"/>')
  const TN = s.cue(2, -.1)
  // 礼品卡出现时桥退场，避免卡片压在桥上
  s.add(br, s.start + .2, { out: s.word(2, 'Deposit', -.4), anim: 'fade' })
  const trail = br.querySelector('.trail')
  const cardEl = place(h('div', { html: giftCard(420) }), 960, 330)
  s.add(cardEl, s.word(2, 'Deposit', -.2), { anim: 'pop' })
  s.add(pill(960, 690, 'deposit once, spend anywhere', '', [ic('check', 30, '#fff', 3)]), s.word(2, 'anywhere', -.3), { anim: 'pop' })

  // 402 在三座桥之间跑来跑去
  const t0 = s.start + .2
  const hops = [X[0], X[1], X[2], X[1], X[0], X[2]]
  hops.forEach((x, i) => B.key(t0 + i * .9, x, 900, { mood: 'confused', dur: .8 }))
  B.key(TN + .2, 1400, 900, { mood: 'confused', shake: true, dur: .6 })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(2, -.8), 300, 930, { mood: 'explain', dur: .9 })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) {
        // 跑过的路线越画越乱
        const n = Math.floor(clamp((t - t0) / (hops.length * .9)) * 40)
        let d = ''
        for (let k = 0; k <= n; k++) { const x = 520 + ((k * 397) % 880), y = 700 + Math.sin(k * 1.7) * 60; d += (k ? ' L' : 'M') + x + ' ' + y.toFixed(0) }
        trail.setAttribute('d', d)
        trail.style.opacity = t < TN ? .8 : Math.max(0, .8 - (t - TN))
      }
      s.update(t)
    },
  }
}
