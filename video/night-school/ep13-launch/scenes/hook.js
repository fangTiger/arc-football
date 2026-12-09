// 小 402 的傻问题：发币一定很难，能发出来的都靠谱吧？→ 老师：一笔交易，谁都能发
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const cn = place(h('div', { style: { width: '220px', height: '220px', borderRadius: '50%', background: 'linear-gradient(135deg,#ffd23f,#f2994a)', border: '10px solid rgba(255,255,255,.6)', boxShadow: '0 0 50px rgba(255,210,63,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', font: 'italic 700 40px var(--num)', color: '#2b2340' } }, 'OFFICIAL'), 960, 450)
  s.add(cn, s.start + .2, { anim: 'pop' })
  s.add(pill(960, 640, 'hard to make = legit?', 'ghost', [ic('chat', 28, '#4a4558', 2.4)]), s.cue(0, .6), { out: s.cue(1, -.1), anim: 'pop' })
  s.add(pill(960, 640, 'one transaction · anyone can send it', 'dark', [ic('users', 30, C.pink, 2.4)]), s.word(1, 'single', -.3), { anim: 'pop' })
  B.key(s.start, 1400, 900, { mood: 'happy', dur: .9 })
  B.key(s.word(1, 'Afraid'), 1400, 900, { mood: 'confused', shake: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(1, -.6), 300, 930, { mood: 'explain', dur: .8 })
  return { update: t => s.update(t) }
}
