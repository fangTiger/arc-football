// 过路费：大多数链用会涨跌的币付（橙色乱跳）vs Arc 用 USDC 付（蓝色平线）→ 官方设计目标约 0.1 美分
import { h, Scene, svgLayer, draw, prog } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('toll', root)
  sectionTitle(s, 'First, the toll', s.cue(0, -.2))
  const chartL = svgLayer(560, 150, `<polyline class="l" fill="none" stroke="${C.volatile}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>`)
  const chartR = svgLayer(560, 150, `<path class="r" d="M10 80 L550 80" pathLength="1" fill="none" stroke="${C.usdc}" stroke-width="7" stroke-linecap="round"/>`)
  for (const c of [chartL, chartR]) { c.style.position = 'relative'; c.style.marginTop = '16px' }
  const left = card(590, 440, 640, 340, [h('div', { style: { padding: '30px 36px' } }, h('div.lab', {}, 'MOST CHAINS'), h('div.big', {}, 'fee in a volatile token'), chartL)], { tab: C.volatile })
  const right = card(1330, 440, 640, 340, [h('div', { style: { padding: '30px 36px' } }, h('div.lab', {}, 'ARC'), h('div.big', {}, 'fee in USDC'), chartR)], { tab: C.usdc })
  s.add(left, s.word(1, 'volatile', -.3), { anim: 'left' })
  s.add(pill(780, 275, 'like ETH', 'ghost'), s.word(1, 'ETH', -.15), { anim: 'pop' })
  s.add(pill(590, 630, 'fee swings ↕', '', [ic('bolt', 28, '#fff')]), s.word(2, 'swings', -.1), { anim: 'pop' })
  s.add(right, s.cue(3, -.15), { anim: 'right' })
  s.add(pill(1330, 630, 'a fee is just dollars', 'cyan', [ic('check', 30, '#0f2b2a', 3)]), s.word(3, 'dollars', -.2), { anim: 'pop' })
  const box = dataBox(960, 820, 900, { n: '≈ $0.001', d: 'design target per ERC-20 transfer · normal load', s: 'Arc docs · checked Dec 9, 2026' })
  box.nEl.style.fontSize = '78px'
  box.style.padding = '16px 30px'
  s.add(box, s.word(4, 'tenth', -.3), { anim: 'up' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.word(2, 'swings'), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.word(3, 'dollars'), 1730, 930, { mood: 'happy', hop: true })
  const rT = s.cue(3, .2)
  return {
    update(t) {
      if (!s.update(t)) return
      const amp = t >= s.word(2, 'swings', -.1) ? 1.6 : 1
      const pts = Array.from({ length: 15 }, (_, k) => `${10 + k * 38},${75 + Math.sin(k * 1.9 + t * 4) * 34 * amp * Math.cos(k * .7 - t * 1.7)}`).join(' ')
      chartL.querySelector('.l').setAttribute('points', pts)
      draw(chartR.querySelector('.r'), prog(t, rT, .9))
    },
  }
}
