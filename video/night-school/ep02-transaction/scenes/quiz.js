// 下课：三张回顾卡 → 下课铃 → 小测验（谁能看到 402 那笔 5 USDC？答案 C 任何人，放进第 3 集开头）→ 402 想花 0.006 USDC 把答案保密被拒 → 片尾小字
import { h, Scene, place, prog } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle, endCredits } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('quiz', root)
  sectionTitle(s, 'Class dismissed', s.cue(0, -.2))
  const o1 = s.cue(1, -.3)
  ;[['mail', 'Public postcards', C.usdc, 'Public'], ['tag', 'Five-line labels', C.yellow, 'Five'], ['eye', 'Whales in plain sight', C.cyan, 'Whales']].forEach(([icon, text, col, w], k) => {
    const c = card(560 + k * 400, 500, 360, 220, [h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '16px' } }, ic(icon, 70, col === C.yellow ? '#c99a12' : col, 2.2), h('div', { style: { font: 'italic 700 34px var(--num)' } }, text))], { tab: col })
    s.add(c, s.word(0, w, -.15), { out: o1, anim: 'up' })
  })
  const TB = s.word(1, 'bell', -.25)
  const bell = place(h('div', {}, ic('bell', 170, C.yellow, 1.8)), 960, 480)
  s.add(bell, TB, { out: s.cue(2, -.3), anim: 'pop' })
  const opt = (k, text, w) => {
    const el = h('div.row', { style: { font: 'italic 700 44px var(--num)', margin: '14px 0' } },
      h('span', { style: { width: '62px', height: '62px', borderRadius: '50%', background: C.pink, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } }, 'ABC'[k]), text)
    s.fx(el, s.word(3, w, -.15), { anim: 'left' })
    return el
  }
  const q = card(900, 500, 1000, 470, [h('div', { style: { padding: '44px 64px' } },
    h('div.chalk', { style: { fontSize: '54px', color: '#1d1a26', marginBottom: '20px' } }, 'Who can see 402’s 5 USDC transfer?'),
    opt(0, 'Just the friend', 'friend'), opt(1, 'Just the two of them', 'two'), opt(2, 'Anyone', 'anyone'))], { tab: C.pink })
  s.add(q, s.cue(2, -.2), { anim: 'pop' })
  s.add(pill(960, 820, 'Answer: next class', 'cyan', [ic('bell', 30, '#0f2b2a', 2.4)]), s.word(5, 'Answer', -.2), { anim: 'pop' })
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
      // 先算本帧的附加位移，再交给场景刷新（否则单帧截图时位移不生效）
      if (t < s.start - .1 || t > s.end + .1) return s.update(t)
      const k = prog(t, TB, 1.4)
      bell.dataset.tf = ` rotate(${Math.sin(k * 26) * 22 * (1 - k)}deg)`
      s.update(t)
    },
  }
}
