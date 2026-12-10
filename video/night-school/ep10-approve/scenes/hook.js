// 小 402 的傻问题：“只是个授权按钮，又没转钱！”→ 老师：钱还没动，但你刚交出一把钥匙 → 402 死机冒烟
import { h, Scene, place, prog } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'
import { keySVG } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const pop = place(h('div', { style: { width: '520px', borderRadius: '22px', background: '#fbfaf6', boxShadow: '0 14px 34px rgba(0,0,0,.35)', overflow: 'hidden' } },
    h('div', { style: { padding: '16px 26px', background: '#ece8df', font: 'italic 700 30px var(--num)', color: '#6b6577' } }, 'Wallet request'),
    h('div', { style: { padding: '30px 34px', font: 'italic 700 40px var(--num)', color: '#1d1a26' } }, 'Approve?'),
    h('div', { style: { display: 'flex', gap: '18px', padding: '0 34px 30px' } },
      h('div', { style: { flex: 1, padding: '14px', borderRadius: '14px', background: '#e3dfd5', textAlign: 'center', font: 'italic 700 30px var(--num)', color: '#6b6577' } }, 'Cancel'),
      h('div', { style: { flex: 1, padding: '14px', borderRadius: '14px', background: C.pink, textAlign: 'center', font: 'italic 700 30px var(--num)', color: '#fff' } }, 'Confirm ✓'))), 760, 470)
  s.add(pop, s.start + .2, { out: s.word(1, 'key', -.4), anim: 'pop' })
  s.add(place(keySVG(260, C.yellow), 760, 470), s.word(1, 'key', -.3), { anim: 'pop' })
  s.add(pill(760, 640, 'you handed over a key', 'dark', [ic('lock', 30, C.yellow, 2.4)]), s.word(1, 'handed', -.2), { anim: 'pop' })
  // 冒烟
  const smoke = place(h('div', { style: { display: 'flex', gap: '10px' } }, ...[0, 1, 2].map(() => h('div', { style: { width: '54px', height: '54px', borderRadius: '50%', background: 'rgba(200,200,210,.75)' } }))), 1300, 690)
  const TS = s.cue(2, -.1)
  s.add(smoke, TS, { anim: 'fade' })
  B.key(s.start, 1300, 900, { mood: 'happy', dur: .9 })
  B.key(s.cue(0, .2), 1300, 900, { mood: 'happy', hop: true })
  B.key(TS, 1300, 900, { mood: 'confused', shake: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(1, -.6), 300, 930, { mood: 'explain', dur: .8 })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) { const k = prog(t, TS, 2); smoke.dataset.tf = ` translateY(${(-k * 60).toFixed(1)}px) scale(${(1 + k * .4).toFixed(2)})` }
      s.update(t)
    },
  }
}
