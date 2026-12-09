// 路况：一辆座位很多的大巴，最近座位大多空着 → 眼下不堵车，过路费也很低（示意图，具体数字留给下一段）
import { h, Scene, svgLayer } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'

const COLS = 20, ROWS = 2
export function build(root, { U, B }) {
  const s = new Scene('traffic', root)
  sectionTitle(s, 'Last, traffic', s.cue(0, -.2))
  let seats = ''
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) seats += `<rect class="seat" data-k="${r * COLS + c}" x="${430 + c * 53}" y="${388 + r * 66}" width="40" height="52" rx="9"/>`
  const bus = svgLayer(1920, 1080, `
    <g class="busg">
    <rect x="380" y="330" width="1160" height="300" rx="46" fill="#ffd23f"/>
    <rect x="410" y="370" width="1100" height="160" rx="20" fill="#1d2444"/>
    ${seats}
    <rect x="380" y="560" width="1160" height="14" fill="#e2ac3f"/>
    <text x="960" y="612" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="34" fill="#5a4300" letter-spacing="8">BLOCK</text>
    <g class="wheel" transform="translate(560 640)"><circle r="46" fill="#20242a"/><circle r="18" fill="#8d99ae"/><rect x="-4" y="-40" width="8" height="80" fill="#3a4048"/></g>
    <g class="wheel" transform="translate(1360 640)"><circle r="46" fill="#20242a"/><circle r="18" fill="#8d99ae"/><rect x="-4" y="-40" width="8" height="80" fill="#3a4048"/></g>
    </g>
    <rect x="0" y="688" width="1920" height="6" fill="#f2efe6" opacity=".35"/><g class="lane"></g>`)
  s.add(bus, s.word(1, 'bus', -.3), { anim: 'up', dist: 40 })
  s.add(pill(700, 800, 'no jams', 'cyan', [ic('check', 30, '#0f2b2a', 3)]), s.word(3, 'jams', -.2), { anim: 'pop' })
  s.add(pill(1220, 800, 'toll stays low', '', [ic('coin', 30, '#fff', 2.4)]), s.word(3, 'low', -.3), { anim: 'pop' })

  const TE = s.word(2, 'empty', -.2)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.word(2, 'empty'), 1730, 930, { mood: 'confused' })
  B.key(s.word(3, 'jams'), 1730, 930, { mood: 'happy', hop: true })
  const els = [...bus.querySelectorAll('.seat')]
  return {
    update(t) {
      if (!s.update(t)) return
      // 一开始座位都亮着（容量很大），说到“空”时除一个座位外全部熄灭
      const k = Math.min(1, Math.max(0, (t - TE) / .8))
      els.forEach((e, i) => {
        const lit = i === 23 || k < (i % 7) / 7 + .05
        e.setAttribute('fill', lit ? C.cyan : '#3a4a7a'); e.setAttribute('opacity', lit ? 1 : .8)
      })
      const rot = t * 240
      bus.querySelectorAll('.wheel').forEach((w, i) => w.setAttribute('transform', `translate(${i ? 1360 : 560} 640) rotate(${rot})`))
      bus.querySelector('.busg').setAttribute('transform', `translate(0 ${Math.sin(t * 8) * 2})`)
      let lane = ''
      for (let j = 0; j < 14; j++) lane += `<rect x="${2000 - ((j * 160 + t * 420) % 2240)}" y="720" width="80" height="10" rx="5" fill="#ffd23f" opacity=".4"/>`
      bus.querySelector('.lane').innerHTML = lane
    },
  }
}
