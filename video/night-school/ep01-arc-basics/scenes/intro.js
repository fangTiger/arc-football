// 一句话 + 比喻：Arc 是 Circle 推出的开放一层公链、兼容 EVM → 一条过路费收美元的高速
import { h, Scene, svgLayer } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('intro', root)
  sectionTitle(s, 'What is Arc?', s.start + .2)
  const out1 = s.cue(2, -.3)
  const row = (icon, text, color) => h('div.row', { style: { font: 'italic 700 40px var(--num)', margin: '10px 0' } }, ic(icon, 40, color, 2.6), text)
  const r1 = row('road', 'open Layer-1 blockchain', C.pink), r2 = row('users', 'built by Circle, issuer of USDC', C.usdc), r3 = row('chat', 'EVM-compatible', C.validator)
  const arcTab = 'linear-gradient(90deg,#3ad6ff,#ffffff,#ff4fa3)'
  const c = card(960, 480, 1000, 330, [h('div', { style: { display: 'flex', alignItems: 'center', height: '100%', padding: '0 56px', gap: '56px' } },
    h('div.chalk', { style: { fontSize: '120px', color: '#2160c4' } }, 'Arc'),
    h('div', {}, r1, r2, r3))], { tab: arcTab })
  s.add(c, s.cue(0, -.1), { out: out1, anim: 'pop' })
  s.fx(r1, s.word(0, 'open', -.1), { anim: 'left' })
  s.fx(r2, s.word(0, 'Circle', -.1), { anim: 'left' })
  s.fx(r3, s.word(1, 'EVM', -.1), { anim: 'left' })
  s.add(pill(960, 740, 'speaks the same language as Ethereum', 'ghost', [ic('chat', 30, '#4a4558')]), s.word(1, 'language', -.2), { out: out1, anim: 'pop' })

  // 比喻：夜间高速 + 收费站
  const road = svgLayer(1920, 1080, `
    <polygon points="880,330 1040,330 1620,940 300,940" fill="#2a3034"/>
    <polyline points="880,330 300,940" stroke="#f2efe6" stroke-width="5" opacity=".6"/><polyline points="1040,330 1620,940" stroke="#f2efe6" stroke-width="5" opacity=".6"/>
    <g class="dash"></g>
    <rect x="610" y="430" width="700" height="44" rx="10" fill="#1d2444" stroke="#ff4fa3" stroke-width="4"/>
    <rect x="640" y="474" width="22" height="150" fill="#3a4a5a"/><rect x="1258" y="474" width="22" height="150" fill="#3a4a5a"/>
    <text x="960" y="462" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="30" fill="#ffe7f3" letter-spacing="6">TOLL</text>`)
  s.add(road, s.cue(2, -.15), { anim: 'fade' })
  const sign = card(960, 330, 420, 120, [h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '18px', font: 'italic 700 52px var(--num)', color: '#2160c4' } }, ic('coin', 56, C.usdc, 2.4), 'USDC only')], { tab: C.usdc })
  s.add(sign, s.word(3, 'USDC', -.15), { anim: 'pop' })
  s.add(pill(960, 760, 'priced in dollars → easy to predict', 'cyan', [ic('check', 30, '#0f2b2a', 3)]), s.word(3, 'predict', -.3), { anim: 'pop' })

  U.key(s.cue(0, -.3), 200, 930, { mood: 'explain' })
  B.key(s.cue(0, -.3), 1730, 930, { mood: 'idle' })
  B.key(s.word(2, 'dollars'), 1730, 930, { mood: 'idle', hop: true })
  return {
    update(t) {
      if (!s.update(t)) return
      // 车道虚线向观众方向流动
      let d = ''
      for (let k = 0; k < 9; k++) {
        const u = ((k / 9) + t * .35) % 1, y = 330 + 610 * u * u, w = 4 + 12 * u, hh = 8 + 46 * u
        d += `<rect x="${960 - w / 2}" y="${y}" width="${w}" height="${hh}" fill="#ffd23f" opacity="${.3 + .6 * u}"/>`
      }
      road.querySelector('.dash').innerHTML = d
    },
  }
}
