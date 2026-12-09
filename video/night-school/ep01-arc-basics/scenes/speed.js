// 速度：区块 = 黄色大巴，约每半秒发一班；开过终点线就最终确认 → 小 402 想撤销转账，死机冒烟
import { h, Scene, svgLayer } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'

const FINISH = 1400, SPEED = 720
function busSVG(x, y, final) {
  return `<g transform="translate(${x} ${y})">
    <rect x="-100" y="-50" width="200" height="92" rx="18" fill="#ffd23f"/>
    <rect x="-86" y="-38" width="172" height="34" rx="8" fill="#1d2444"/>
    ${[-62, -20, 22, 64].map(cx => `<rect x="${cx - 16}" y="-34" width="32" height="26" rx="5" fill="#3a4a7a"/>`).join('')}
    <text x="0" y="28" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="24" fill="#5a4300" letter-spacing="3">BLOCK</text>
    <circle cx="-58" cy="44" r="15" fill="#20242a"/><circle cx="58" cy="44" r="15" fill="#20242a"/>
    ${final ? `<g transform="translate(64 -64) rotate(-10)"><rect x="-56" y="-18" width="112" height="36" rx="8" fill="${C.ok}"/><text x="0" y="9" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="24" fill="#fff">FINAL ✓</text></g>` : ''}
  </g>`
}

export function build(root, { U, B }) {
  const s = new Scene('speed', root)
  sectionTitle(s, 'Next, speed', s.cue(0, -.2))
  const road = svgLayer(1920, 1080, `
    <rect x="0" y="440" width="1920" height="200" fill="#2a3034"/>
    <rect x="0" y="440" width="1920" height="5" fill="#f2efe6" opacity=".5"/><rect x="0" y="635" width="1920" height="5" fill="#f2efe6" opacity=".5"/>
    <g class="lane"></g><g class="fin"></g><g class="buses"></g>`)
  s.add(road, s.cue(0, .1), { anim: 'fade' })
  const T0 = s.word(1, 'bus', -.2), TF = s.word(2, 'final', -.2)
  s.add(pill(560, 330, 'a new bus ≈ every 0.5 s', 'cyan', [ic('clock', 30, '#0f2b2a', 2.6)]), s.word(1, 'half', -.2), { anim: 'pop' })
  s.add(pill(FINISH, 330, 'final in under 1 s', '', [ic('check', 30, '#fff', 3)]), TF, { anim: 'pop' })
  s.add(pill(960, 790, 'No undo button', 'dark', [ic('ban', 32, C.pink, 2.6)]), s.word(4, 'undo', -.2), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.cue(3, -.6), 1600, 930, { mood: 'confused', dur: .5 })
  B.key(s.cue(4, -.05), 1600, 930, { mood: 'crash', shake: true })
  return {
    update(t) {
      if (!s.update(t)) return
      let lane = ''
      for (let k = 0; k < 14; k++) lane += `<rect x="${((k * 160 + t * 300) % 2240) - 160}" y="535" width="80" height="10" rx="5" fill="#ffd23f" opacity=".45"/>`
      road.querySelector('.lane').innerHTML = lane
      road.querySelector('.fin').innerHTML = t >= TF ? `<line x1="${FINISH}" y1="430" x2="${FINISH}" y2="650" stroke="#fff" stroke-width="6" stroke-dasharray="14 10"/>` : ''
      let b = ''
      if (t >= T0) {
        const n = Math.floor((t - T0) / .5)
        for (let k = Math.max(0, n - 6); k <= n; k++) {
          const x = -110 + (t - T0 - k * .5) * SPEED
          if (x > 2050) continue
          b += busSVG(x, 545 + Math.sin(t * 9 + k) * 1.5, t >= TF && x > FINISH + 100)
        }
      }
      road.querySelector('.buses').innerHTML = b
    },
  }
}
