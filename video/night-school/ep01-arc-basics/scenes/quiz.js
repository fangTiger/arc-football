// 下课：三张回顾卡 → 下课铃 → 小测验（答案放进第 2 集开头）→ 小 402 想花 0.006 USDC 买答案被拒 → 片尾小字
import { h, Scene, place, prog } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle, endCredits } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('quiz', root)
  sectionTitle(s, 'Class dismissed', s.cue(0, -.2))
  const o1 = s.cue(1, -.3)
  ;[['coin', 'Dollar tolls', C.usdc, 'Dollar'], ['wheel', 'Rotating drivers', C.validator, 'Rotating'], ['road', 'A quiet road, for now', C.cyan, 'quiet']].forEach(([icon, text, col, w], k) => {
    const c = card(560 + k * 400, 500, 360, 220, [h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '16px' } }, ic(icon, 70, col, 2.2), h('div', { style: { font: 'italic 700 36px var(--num)' } }, text))], { tab: col })
    s.add(c, s.word(0, w, -.15), { out: o1, anim: 'up' })
  })
  const TB = s.word(1, 'bell', -.25)
  const bell = place(h('div', {}, ic('bell', 170, C.yellow, 1.8)), 960, 480)
  s.add(bell, TB, { out: s.cue(2, -.3), anim: 'pop' })
  const o3 = s.cue(4, -.3) + 99
  const opt = (k, text, w) => {
    const el = h('div.row', { style: { font: 'italic 700 44px var(--num)', margin: '14px 0' } },
      h('span', { style: { width: '62px', height: '62px', borderRadius: '50%', background: C.pink, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } }, 'ABC'[k]), text)
    s.fx(el, s.word(3, w, -.15), { anim: 'left' })
    return el
  }
  const q = card(900, 500, 1000, 470, [h('div', { style: { padding: '44px 64px' } },
    h('div.chalk', { style: { fontSize: '54px', color: '#1d1a26', marginBottom: '20px' } }, 'How often does Arc make a new block?'),
    opt(0, 'Every 12 seconds', '12'), opt(1, 'About every half second', 'half'), opt(2, 'Every 10 minutes', '10'))], { tab: C.pink })
  s.add(q, s.cue(2, -.2), { out: o3, anim: 'pop' })
  s.add(pill(960, 820, 'Answer: next class', 'cyan', [ic('bell', 30, '#0f2b2a', 2.4)]), s.word(5, 'answer', -.2), { anim: 'pop' })
  endCredits(s, s.cueEnd(5, .2))

  U.key(s.start, 200, 930, { mood: 'explain' })
  U.key(TB, 200, 930, { mood: 'happy', hop: true })
  U.key(s.cue(2, -.2), 200, 930, { mood: 'explain' })
  U.key(s.cueEnd(5, .1), 200, 930, { mood: 'happy', hop: true })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(TB, 1730, 930, { mood: 'idle', hop: true })
  B.key(s.cue(4, -.3), 1730, 930, { mood: 'happy', hop: true })
  B.key(s.word(5, 'Nope'), 1730, 930, { mood: 'confused', dur: .6 })
  B.key(s.cueEnd(5, .1), 1730, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      if (!s.update(t)) return
      const k = prog(t, TB, 1.4)
      bell.dataset.tf = ` rotate(${Math.sin(k * 26) * 22 * (1 - k)}deg)`
    },
  }
}
