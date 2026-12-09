// 毕业：十六张课程卡依次点亮（全系列回顾）→ 最后一次下课铃 → 谢谢来上夜校 → 402：能拿 NFT 毕业证吗？→ 给你，编号 402，独一无二（只是动画，不真铸造）→ 片尾字幕
import { h, Scene, place, prog } from '../../src/core.js'
import { ic, C, sectionTitle, endCredits } from '../../src/ui.js'

const L = ['What is Arc?', 'A transaction', 'Where USDC comes from', 'CCTP', 'Gateway', 'x402', 'Agent IDs', 'StableFX', 'DEX', 'Approvals', 'Smart accounts', 'Lending', 'Launching a coin', 'Contracts', 'Assets & NFTs', 'Cards']
export function build(root, { U, B }) {
  const s = new Scene('finale', root)
  sectionTitle(s, 'Graduation night', s.cue(0, -.2))
  const OUT = s.cue(1, -.3)
  const t0 = s.cue(0, .2), span = Math.max(1.6, s.lines[0].end - s.lines[0].start - .6)
  L.forEach((t, i) => {
    const el = place(h('div', { style: { width: '250px', height: '96px', borderRadius: '14px', background: '#fbfaf6', borderTop: `8px solid ${[C.pink, C.cyan, C.yellow, C.validator][i % 4]}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 18px rgba(0,0,0,.3)' } },
      h('div', { style: { font: '700 20px Menlo, monospace', color: '#8b8597' } }, 'LESSON ' + (i + 1)), h('div', { style: { font: 'italic 700 26px var(--num)', color: '#1d1a26' } }, t)), 480 + (i % 4) * 320, 300 + Math.floor(i / 4) * 130)
    s.add(el, t0 + (i / 16) * span, { out: OUT, anim: 'pop' })
  })
  const TB = s.word(1, 'bell', -.25)
  const bell = place(h('div', {}, ic('bell', 170, C.yellow, 1.8)), 960, 460)
  s.add(bell, TB, { out: s.cue(3, -.3), anim: 'pop' })
  const dip = place(h('div', { style: { width: '420px', padding: '30px', background: '#fbfaf6', borderRadius: '12px', border: '6px double #c99a12', boxShadow: '0 0 60px rgba(255,210,63,.45)', textAlign: 'center' } },
    h('div', { style: { font: '600 22px Menlo, monospace', color: '#8b8597', letterSpacing: '4px' } }, 'NIGHT SCHOOL DIPLOMA'),
    h('div', { style: { font: 'italic 700 80px var(--num)', color: C.validator, margin: '10px 0' } }, '#402'),
    h('div', { style: { font: 'italic 700 30px var(--num)', color: '#1d1a26' } }, 'one of a kind')), 960, 460)
  s.add(dip, s.word(4, '402', -.4), { anim: 'pop' })
  endCredits(s, s.cueEnd(4, .2))
  U.key(s.start, 200, 930, { mood: 'explain' })
  U.key(TB, 200, 930, { mood: 'happy', hop: true })
  U.key(s.cue(4, -.1), 200, 930, { mood: 'explain' })
  U.key(s.cueEnd(4, .1), 200, 930, { mood: 'happy', hop: true })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(TB, 1730, 930, { mood: 'idle', hop: true })
  B.key(s.cue(3, -.2), 1730, 930, { mood: 'happy', hop: true })
  B.key(s.word(4, '402'), 1730, 930, { mood: 'happy', hop: true })
  B.key(s.cueEnd(4, .1), 1730, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) {
        const k = prog(t, TB, 1.4); bell.dataset.tf = ` rotate(${Math.sin(k * 26) * 22 * (1 - k)}deg)`
        const g = prog(t, s.word(4, '402', -.4), 1.2); dip.dataset.tf = ` rotate(${(Math.sin(g * 9) * 4 * (1 - g)).toFixed(2)}deg)`
      }
      s.update(t)
    },
  }
}
