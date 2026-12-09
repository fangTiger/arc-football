// 小 402 的傻问题：私钥丢了，钱是不是永远找不回来？→ 老师：普通钱包又没备份，是的；不过还有另一种账户
import { h, Scene, place, prog } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'
import { brassKey } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const k = place(brassKey(220), 900, 420)
  s.add(k, s.start + .2, { anim: 'pop' })
  const drain = place(h('div', { style: { width: '260px', height: '60px', borderRadius: '10px', background: '#141a33', border: '5px solid #4a5590', backgroundImage: 'repeating-linear-gradient(90deg,#4a5590 0 8px,transparent 8px 30px)' } }), 900, 720)
  s.add(drain, s.start + .3, { anim: 'fade' })
  const TD = s.cue(0, .6)
  s.add(pill(900, 300, 'private key', 'ghost', [ic('lock', 28, '#4a4558', 2.4)]), s.start + .4, { out: TD, anim: 'pop' })
  s.add(pill(900, 830, 'plain wallet + no backup = gone', 'dark', [ic('ban', 30, C.pink, 2.4)]), s.word(1, 'backup', -.3), { anim: 'pop' })
  B.key(s.start, 1300, 900, { mood: 'confused', dur: .9 })
  B.key(s.cue(0, .2), 1300, 900, { mood: 'confused', shake: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(1, -.6), 300, 930, { mood: 'explain', dur: .8 })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) { const z = prog(t, TD, .9); k.dataset.tf = ` translateY(${(z * z * 300).toFixed(1)}px) rotate(${(z * 90).toFixed(1)}deg)`; k.style.opacity = String(1 - Math.max(0, z - .8) * 5) }
      s.update(t)
    },
  }
}
