// 离谱真数据：一镜一个虚线数据框，先框再数字再结论；每个都带来源和日期
import { h, Scene, svgLayer, countUp, prog, lerp, easeOut } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'mainnet', -.2), { anim: 'pop' })
  const Y = 500, W = 1000
  // 1：30 块 15 个提议者各 2 块
  const o1 = s.cue(3, -.35)
  const b1 = dataBox(960, Y, W, { n: '15 × 2', d: '30 blocks in this sample · 15 proposers · 2 blocks each', s: 'Arc mainnet · Dec 9, 2026' })
  s.add(b1, s.cue(1, -.1), { out: o1 })
  s.fx(b1.nEl, s.word(1, 'fifteen', -.1), { anim: 'pop' })
  s.add(pill(960, 780, 'neater than a school timetable', 'cyan'), s.word(2, 'Neater', -.2), { out: o1, anim: 'pop' })
  // 2：平均 1.9%，最满 23%
  const o2 = s.cue(5, -.35)
  const b2 = dataBox(960, Y - 20, W, { n: '0.0%', d: 'average block fullness', x: 'busiest block: 23%', s: 'Arc mainnet · Dec 4, 2026' })
  s.add(b2, s.cue(3, .1), { out: o2 })
  s.fx(b2.querySelector('.x'), s.word(4, 'busiest', -.1), { anim: 'left' })
  const bar = svgLayer(1000, 80, `<rect x="0" y="20" width="1000" height="34" rx="17" fill="rgba(255,255,255,.12)"/><rect class="f" x="0" y="20" width="0" height="34" rx="17" fill="${C.cyan}"/><g class="m" opacity="0"><rect x="227" y="6" width="6" height="62" rx="3" fill="${C.yellow}"/><text x="240" y="76" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="22" fill="${C.yellow}">23%</text></g>`)
  bar.style.left = '460px'; bar.style.top = '700px'
  s.add(bar, s.cue(3, .2), { out: o2, anim: 'fade' })
  s.add(pill(960, 850, 'plenty of empty seats', 'cyan'), s.word(4, 'Plenty', -.2), { out: o2, anim: 'pop' })
  // 3：基础费恒为 20 gwei = 协议最低值
  const o3 = s.cue(7, -.35)
  const b3 = dataBox(960, Y, W, { n: '20 gwei', d: 'base fee across 200 blocks', x: '= the protocol minimum', s: 'gwei here = billionths of a USDC · Arc mainnet · Dec 4, 2026' })
  s.add(b3, s.cue(5, .1), { out: o3 })
  s.fx(b3.querySelector('.x'), s.word(6, 'minimum', -.3), { anim: 'left' })
  s.add(pill(960, 800, 'the toll is lying on the floor', '', [ic('coin', 30, '#fff', 2.4)]), s.word(6, 'floor', -.4), { out: o3, anim: 'pop' })
  // 4：实测每秒约 2 块
  const b4 = dataBox(960, Y, W, { n: '≈ 2 blocks/s', d: 'measured 1.83–1.97 per second', x: 'docs: about 0.5 s per block', s: 'Arc mainnet · Nov 19 & Dec 4, 2026' })
  s.add(b4, s.cue(7, .1))
  s.fx(b4.querySelector('.x'), s.word(7, 'docs', -.2), { anim: 'left' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  U.key(s.word(2, 'Neater'), 200, 930, { mood: 'happy', hop: true })
  U.key(s.cue(3), 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.word(2, 'Neater'), 1730, 930, { mood: 'happy', hop: true })
  B.key(s.cue(3), 1730, 930, { mood: 'idle' })
  B.key(s.word(6, 'floor'), 1730, 930, { mood: 'happy', hop: true })
  B.key(s.cue(7), 1730, 930, { mood: 'idle' })
  const T2 = s.cue(3, .3), TM = s.word(4, 'busiest', -.1)
  return {
    update(t) {
      if (!s.update(t)) return
      countUp(b2.nEl, 0, 1.9, t, T2, 1.2, v => v.toFixed(1) + '%')
      bar.querySelector('.f').setAttribute('width', lerp(0, 19, easeOut(prog(t, T2, 1.2))))
      bar.querySelector('.m').setAttribute('opacity', prog(t, TM, .4))
    },
  }
}
