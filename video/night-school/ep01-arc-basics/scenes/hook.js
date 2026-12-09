// 开场：小 402 带着“先买会涨跌的币付手续费”的误解登场 → 老师：你手里的 USDC 就能付
import { h, Scene, svgLayer } from '../../src/core.js'
import { card, pill, ic, C } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  // 第 1 句气泡：头顶一条忽上忽下的币价折线（波动代币，橙色）
  const chart = svgLayer(520, 220, `<polyline class="vol" fill="none" stroke="${C.volatile}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>`)
  const box = card(700, 470, 560, 300, [h('div', { style: { padding: '26px 30px' } }, h('div.lab', {}, 'SOME GAS TOKEN'), h('div.big', { style: { color: C.volatile } }, 'up ↑ down ↓ up ↑'), chart)], { tab: C.volatile })
  chart.style.position = 'relative'; chart.style.marginTop = '6px'
  s.add(box, s.cue(1, -.2), { out: s.cue(2, .3), anim: 'pop' })
  // 第 2 句：光圈套住小 402 手里的币
  const ring = h('div', { style: { position: 'absolute', left: '1253px', top: '839px', width: '96px', height: '96px', borderRadius: '50%', border: `5px solid ${C.cyan}`, boxShadow: `0 0 30px ${C.cyan}, inset 0 0 20px ${C.cyan}` }, 'data-ax': 1 })
  s.add(ring, s.word(2, 'USDC', -.1), { out: s.cueEnd(2, -.1), anim: 'pop' })
  s.add(pill(860, 600, 'USDC pays the fees', 'cyan', [ic('check', 30, '#0f2b2a', 3)]), s.word(2, 'pays', -.15), { anim: 'pop' })

  B.key(0, 1180, 900, { mood: 'confused', dur: 0 })
  B.key(s.cue(1, -.1), 1180, 900, { mood: 'confused', shake: true })
  B.key(s.word(2, 'fees'), 1180, 900, { mood: 'idle', hop: true })
  B.key(s.cueEnd(2, .1), 1180, 900, { mood: 'happy' })
  U.key(0, -200, 930, { hide: true, dur: 0 })
  U.key(s.cue(2, -.9), -200, 930, { dur: 0 })
  U.key(s.cue(2, -.8), 560, 930, { mood: 'explain', dur: .9 })
  return {
    update(t) {
      if (!s.update(t)) return
      const pts = Array.from({ length: 14 }, (_, k) => `${k * 38 + 6},${110 + Math.sin(k * 1.7 + t * 5) * 70 * Math.cos(k * .9 - t * 2.3)}`).join(' ')
      chart.querySelector('.vol').setAttribute('points', pts)
      ring.style.transform = `translate(-50%,-50%) scale(${1 + Math.sin(t * 6) * .06})`
    },
  }
}
