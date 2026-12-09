// 进城还是出城：城门两侧，从别的链进来的铸造 = 钱进城（蓝），为跨链出去的销毁 = 钱出城（火红）
import { h, Scene, svgLayer, prog } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('flow', root)
  sectionTitle(s, 'In or out of town?', s.start + .2)
  const gate = svgLayer(1920, 1080, `
    <rect x="760" y="330" width="90" height="420" rx="10" fill="#2a3266" stroke="#3ad6ff" stroke-width="4"/>
    <rect x="1070" y="330" width="90" height="420" rx="10" fill="#2a3266" stroke="#3ad6ff" stroke-width="4"/>
    <path d="M850 420 Q960 300 1070 420" fill="none" stroke="#3ad6ff" stroke-width="10"/>
    <rect x="740" y="300" width="130" height="40" rx="8" fill="#3a4680"/><rect x="1050" y="300" width="130" height="40" rx="8" fill="#3a4680"/>
    <text x="960" y="290" text-anchor="middle" font-family="Chalkboard SE" font-weight="700" font-size="44" fill="#f2efe6">NIGHT CITY</text>
    <rect x="0" y="748" width="1920" height="6" fill="#3ad6ff" opacity=".5"/>
    <g class="cin"></g><g class="cout"></g>`)
  s.add(gate, s.start + .2, { anim: 'fade' })
  const TI = s.word(1, 'mint', -.2), TO = s.word(2, 'burn', -.2)
  s.add(pill(560, 450, 'mint from another chain', '', [ic('arrowIn', 30, '#fff', 2.4)]), TI, { anim: 'pop' })
  s.add(pill(560, 530, 'money coming in', 'cyan'), s.word(1, 'coming', -.2), { anim: 'pop' })
  s.add(pill(1370, 450, 'burn to go to another chain', '', [ic('arrowOut', 30, '#fff', 2.4)]), TO, { anim: 'pop' })
  s.add(pill(1370, 530, 'money heading out', 'ghost'), s.word(2, 'heading', -.2), { anim: 'pop' })
  s.add(pill(960, 850, 'watch the reasons', 'dark', [ic('eye', 30, C.cyan, 2.4)]), s.word(0, 'reasons', -.2), { anim: 'pop' })
  const cin = gate.querySelector('.cin'), cout = gate.querySelector('.cout')

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(TI, 1730, 930, { mood: 'happy', hop: true })
  B.key(TO, 1730, 930, { mood: 'confused', shake: true })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) {
        // 蓝币从左外侧穿过城门进城；火红币从城门往右出城
        const coin = (x, col) => `<circle cx="${x.toFixed(0)}" cy="700" r="22" fill="${col}"/><text x="${x.toFixed(0)}" y="709" text-anchor="middle" font-family="Avenir Next" font-weight="800" font-size="24" fill="#fff">$</text>`
        let a = '', b = ''
        if (t > TI) for (let k = 0; k < 4; k++) { const x = 380 + (((t - TI) * 200 + k * 140) % 560); a += coin(x, C.usdc) }
        if (t > TO) for (let k = 0; k < 4; k++) { const x = 980 + (((t - TO) * 200 + k * 140) % 560); b += coin(x, C.fire) }
        cin.innerHTML = a; cout.innerHTML = b
      }
      s.update(t)
    },
  }
}
