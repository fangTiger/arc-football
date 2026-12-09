// 离谱真数据：7 天约 4,000 笔存入带进约 3.55 亿、一万六千多笔转出带走约 3.54 亿（截至 2026-11-19）→ 402：旋转门？→ 平均来看大块进、小块出
import { h, Scene, svgLayer, countUp } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET · 7 DAYS', 'dark'), s.word(0, 'seven', -.2), { anim: 'pop' })
  const b1 = dataBox(640, 420, 620, { n: '0', d: 'USDC in · 3,987 deposits', x: 'avg ≈ 89K each', s: '7 days to Nov 19, 2026 · USDC only' })
  const b2 = dataBox(1280, 420, 620, { n: '0', d: 'USDC out · 16,470 transfers', x: 'avg ≈ 21K each', s: '7 days to Nov 19, 2026 · USDC only' })
  b2.nEl.style.color = C.pink
  const T1 = s.word(1, 'brought', -.2), T2 = s.word(2, 'took', -.2)
  s.add(b1, s.cue(1, -.1))
  s.add(b2, s.cue(2, -.1))
  s.fx(b1.querySelector('.x'), s.word(5, 'big', -.2), { anim: 'left' })
  s.fx(b2.querySelector('.x'), s.word(5, 'smaller', -.2), { anim: 'left' })
  // 旋转门
  const door = svgLayer(300, 300, `<circle cx="150" cy="150" r="120" fill="none" stroke="#3ad6ff" stroke-width="6" opacity=".6"/><g class="w"><rect x="146" y="40" width="8" height="220" rx="4" fill="#f2efe6"/><rect x="40" y="146" width="220" height="8" rx="4" fill="#f2efe6"/></g>`)
  door.style.left = '810px'; door.style.top = '600px'
  s.add(door, s.cue(3, -.1), { anim: 'pop' })
  s.add(pill(1330, 750, 'almost as much out as in', 'cyan'), s.word(4, 'Almost', -.2), { anim: 'pop' })
  const w = door.querySelector('.w')

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.cue(3, -.1), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.word(4, 'Pretty'), 1730, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      countUp(b1.nEl, 0, 355, t, T1, 1.2, v => '≈ ' + Math.round(v) + 'M')
      countUp(b2.nEl, 0, 354, t, T2, 1.2, v => '≈ ' + Math.round(v) + 'M')
      w.setAttribute('transform', `rotate(${(t * 90) % 360} 150 150)`)
      s.update(t)
    },
  }
}
