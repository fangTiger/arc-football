// 成交：放进一种币（USDC 筐变满），拿走另一种（cirBTC 筐变浅），价签往上跳；大单连自己的成交价都推高
import { Scene, place, prog, easeInOut } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { stall } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('swap', root)
  sectionTitle(s, 'A swap', s.start + .2)
  const st = place(stall(600), 900, 520)
  s.add(st, s.start + .1, { anim: 'fade' })
  s.add(pill(560, 300, 'USDC in', 'cyan', [ic('arrowIn', 30, '#0f2b2a', 2.4)]), s.word(0, 'in', -.2), { anim: 'pop' })
  s.add(pill(1240, 300, 'cirBTC out', '', [ic('arrowOut', 30, '#fff', 2.4)]), s.word(0, 'out', -.2), { anim: 'pop' })
  const T1 = s.word(0, 'in', -.1), T2 = s.cue(2, .2)
  s.add(pill(1400, 640, 'big order → pricier as it fills', 'dark', [ic('bolt', 30, C.yellow, 2.4)]), s.word(2, 'big', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(1, -.1), 1760, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) {
        // 第一笔小成交，第二笔大单：USDC 越来越多，cirBTC 越来越少，价签上涨
        const k1 = easeInOut(prog(t, T1, 1)), k2 = easeInOut(prog(t, T2, 2.2))
        const a = .5 + k1 * .15 + k2 * .3, b = .5 - k1 * .12 - k2 * .25
        st.fill(a, b)
        st.tag.textContent = 'cirBTC price ' + (k1 + k2 > .05 ? '▲'.repeat(1 + Math.round(k1 + k2 * 2)) : '·')
      }
      s.update(t)
    },
  }
}
