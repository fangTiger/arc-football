// 小 402 的傻问题：“我是 AI，连银行卡都没有，怎么买东西？”→ 老师：你的名字就是答案（#402 工牌发光）
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const cardEl = place(h('div', { style: { width: '300px', height: '186px', borderRadius: '20px', border: '5px dashed rgba(255,255,255,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', font: 'italic 700 36px var(--num)', color: 'rgba(255,255,255,.7)' } }, 'bank card?'), 760, 520)
  s.add(cardEl, s.word(0, 'bank', -.3), { anim: 'pop' })
  s.add(place(h('div', {}, ic('cross', 200, C.pink, 3)), 760, 520), s.cue(1, .2), { anim: 'pop' })
  const badge = pill(1180, 520, '#402 = HTTP 402', '', [ic('chat', 30, '#fff', 2.4)])
  s.add(badge, s.word(2, 'named', -.2), { anim: 'pop' })
  const ring = h('div', { style: { position: 'absolute', left: '1180px', top: '850px', width: '120px', height: '70px', borderRadius: '50%', border: `5px solid ${C.pink}`, boxShadow: `0 0 30px ${C.pink}` }, 'data-ax': 1 })
  s.add(ring, s.word(2, 'answer', -.2), { anim: 'pop' })

  B.key(s.start, 1180, 900, { mood: 'confused', dur: .9 })
  B.key(s.cue(0, .2), 1180, 900, { mood: 'confused', shake: true })
  B.key(s.word(2, 'answer'), 1180, 900, { mood: 'happy', hop: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(2, -.8), 360, 930, { mood: 'explain', dur: .9 })
  return { update(t) { if (t >= s.start - .1 && t <= s.end + .1) ring.dataset.tf = ` scale(${(1 + Math.sin(t * 6) * .06).toFixed(3)})`; s.update(t) } }
}
