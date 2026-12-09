// 离谱真数据：铸造约 2.5 次/分钟、销毁约 3 次/分钟（2026-12-05 采样）→ 天平略向销毁倾斜 → 402：城要变小了？→ 这是次数，不是金额
import { h, Scene, svgLayer, countUp, prog, easeInOut, lerp } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'mainnet', -.2), { anim: 'pop' })
  const b1 = dataBox(640, 400, 600, { n: '0', d: 'USDC mints per minute', x: 'measured 2.45', s: 'Arc mainnet · Dec 5, 2026' })
  const b2 = dataBox(1280, 400, 600, { n: '0', d: 'USDC burns per minute', x: 'measured 3.0', s: 'Arc mainnet · Dec 5, 2026' })
  b1.nEl.style.color = C.usdc; b2.nEl.style.color = C.fire
  const T1 = s.word(1, 'minted', -.3), T2 = s.word(2, 'burned', -.3), T3 = s.word(3, 'outnumbered', -.4)
  s.add(b1, s.cue(1, -.1))
  s.add(b2, s.cue(2, -.1))
  // 天平：右边（销毁）略低
  const scale = svgLayer(1920, 1080, `<g transform="translate(960 640)"><rect x="-8" y="0" width="16" height="170" fill="#c4cfe2"/><rect x="-90" y="166" width="180" height="16" rx="8" fill="#c4cfe2"/>
    <g class="beam"><rect x="-330" y="-8" width="660" height="16" rx="8" fill="#f2efe6"/>
    <g transform="translate(-320 0)"><line x1="0" y1="0" x2="0" y2="80" stroke="#f2efe6" stroke-width="4"/><ellipse cx="0" cy="84" rx="80" ry="16" fill="${C.usdc}"/><text x="0" y="130" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="30" fill="${C.usdc}">mints</text></g>
    <g transform="translate(320 0)"><line x1="0" y1="0" x2="0" y2="80" stroke="#f2efe6" stroke-width="4"/><ellipse cx="0" cy="84" rx="80" ry="16" fill="${C.fire}"/><text x="0" y="130" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="30" fill="${C.fire}">burns</text></g></g></g>`)
  s.add(scale, T3 - .2, { anim: 'fade' })
  s.add(pill(960, 880, 'counts, not amounts', 'cyan', [ic('list', 30, '#0f2b2a', 2.6)]), s.word(5, 'counts', -.2), { anim: 'pop' })
  const beam = scale.querySelector('.beam')

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.cue(4, -.1), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.word(5, 'counts'), 1730, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      countUp(b1.nEl, 0, 2.5, t, T1, 1.1, v => '≈ ' + v.toFixed(1))
      countUp(b2.nEl, 0, 3.0, t, T2, 1.1, v => '≈ ' + v.toFixed(1))
      beam.setAttribute('transform', `rotate(${(lerp(0, 5, easeInOut(prog(t, T3, 1))) + Math.sin(t * 2) * .6).toFixed(2)})`)
      s.update(t)
    },
  }
}
