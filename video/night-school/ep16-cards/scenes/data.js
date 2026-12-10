// 离谱真数据（主网，截至 12-10 的 24 小时，只统计不存地址）：约 28,800 条、每分钟约 20 条、约 9,500 个钱包 → 欧元 84%、约四分之三是刷卡和网购 → 24 小时时钟：世界时凌晨 1 点亚太币种约五分之一，欧洲白天 1–3% → 402：不夜城果然不睡
import { h, Scene, place, prog, svgLayer } from '../../src/core.js'
import { pill, ic, C, sectionTitle, dataBox } from '../../src/ui.js'

// 每个 UTC 整点的亚太币种占比（%），来自实测
const APAC = [12, 21, 17, 18, 15, 12, 11, 8, 3, 3, 3, 2, 2, 1, 3, 1, 1, 2, 1, 2, 4, 4, 9, 11]
export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET · 24 HOURS', 'dark'), s.word(0, 'real', -.2), { anim: 'pop' })
  const OUT = s.cue(3, -.3)
  s.add(dataBox(640, 420, 600, { n: '≈ 28,800', d: 'card & bank records', x: '≈ 20 / min · ≈ 9,500 wallets', s: 'Arc mainnet · 24 h to Dec 10, 2026' }), s.word(0, 'numbers', -.2), { out: OUT })
  s.add(dataBox(1280, 420, 600, { n: 'EUR 84%', d: 'of records', x: '≈ 3 in 4 are card payments, in shops & online', s: 'Arc mainnet · 24 h to Dec 10, 2026' }), s.cue(2, -.1), { out: OUT })
  // 24 小时时钟环：每个整点一根柱，长度 = 亚太占比
  const cx = 960, cy = 520, r0 = 130
  const bars = APAC.map((v, hr) => { const a = (hr / 24) * Math.PI * 2 - Math.PI / 2; const r1 = r0 + 16 + v * 9; return `<line class="b" data-h="${hr}" x1="${cx + Math.cos(a) * r0}" y1="${cy + Math.sin(a) * r0}" x2="${cx + Math.cos(a) * r1}" y2="${cy + Math.sin(a) * r1}" stroke="${v >= 10 ? C.cyan : '#6f7aa8'}" stroke-width="22" stroke-linecap="round"/>` }).join('')
  const labels = [0, 6, 12, 18].map(hr => { const a = (hr / 24) * Math.PI * 2 - Math.PI / 2; return `<text x="${cx + Math.cos(a) * (r0 - 40)}" y="${cy + Math.sin(a) * (r0 - 40) + 12}" text-anchor="middle" font-family="Menlo" font-size="30" fill="#c4cfe2">${hr}h</text>` }).join('')
  const clock = svgLayer(1920, 1080, `<circle cx="${cx}" cy="${cy}" r="${r0 - 6}" fill="#141a33" stroke="#4a5590" stroke-width="4"/>${labels}<text x="${cx}" y="${cy + 70}" text-anchor="middle" font-family="Menlo" font-size="24" fill="#8b8597">UTC</text>${bars}`)
  s.add(clock, s.cue(3, -.2), { anim: 'fade' })
  const lines = clock.querySelectorAll('.b')
  s.add(pill(1460, 330, '1 a.m. UTC · Asia-Pacific ≈ 21%', 'cyan', [ic('clock', 28, '#0f2b2a', 2.4)]), s.word(4, 'fifth', -.3), { anim: 'pop' })
  s.add(pill(1460, 430, 'European daytime · only 1–3%', 'ghost', [ic('eye', 28, '#4a4558', 2.4)]), s.word(5, 'daytime', -.3), { anim: 'pop' })
  s.add(pill(470, 300, 'Europe sleeps · Asia-Pacific is busy', 'dark', [ic('bolt', 30, C.yellow, 2.4)]), s.cue(6, -.1), { anim: 'pop' })
  const TC = s.cue(3, .2)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(7, -.1), 1760, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) { const k = prog(t, TC, 2.4); lines.forEach((l, i) => { l.style.opacity = k * 24 > i ? 1 : 0 }) }
      s.update(t)
    },
  }
}
