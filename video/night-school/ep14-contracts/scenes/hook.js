// 小 402 的傻问题：合约上链就永远改不了？→ 老师：有时候，要看怎么造的、房产证在谁手里
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const stone = place(h('div', { style: { width: '300px', height: '360px', borderRadius: '150px 150px 16px 16px', background: '#4a4558', border: '8px solid #6b6577', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px' } },
    h('div.chalk', { style: { fontSize: '48px', color: '#f2efe6' } }, 'CONTRACT'), h('div', { style: { font: '600 26px Menlo, monospace', color: '#c4cfe2' } }, 'set in stone?')), 960, 470)
  s.add(stone, s.start + .2, { anim: 'pop' })
  s.add(pill(960, 720, 'depends: how it’s built · who holds the deed', 'dark', [ic('lock', 30, C.yellow, 2.4)]), s.word(1, 'depends', -.3), { anim: 'pop' })
  B.key(s.start, 1400, 900, { mood: 'confused', dur: .9 })
  B.key(s.cue(0, .3), 1400, 900, { mood: 'confused', shake: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(1, -.6), 300, 930, { mood: 'explain', dur: .8 })
  return { update: t => s.update(t) }
}
