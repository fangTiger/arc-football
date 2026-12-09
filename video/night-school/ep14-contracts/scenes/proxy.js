// 门面不变、里面装修：可升级的代理合约，地址不变、背后逻辑可换 → 换逻辑叫升级 → 402：门面没变屋里全换了？→ 从外面看发现不了，除非查升级事件 → 上个月查过的合约今天可能跑另一套代码
import { Scene, place, prog } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { building } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('proxy', root)
  sectionTitle(s, 'Same front door, new rooms', s.start + .2)
  const bd = place(building(340, '0xA1…'), 760, 520)
  s.add(bd, s.cue(0, -.1), { anim: 'up' })
  s.add(pill(760, 830, 'address stays the same', 'ghost', [ic('pin', 28, '#4a4558', 2.4)]), s.word(1, 'address', -.3), { anim: 'pop' })
  s.add(pill(1260, 400, 'upgradeable proxy', 'cyan', [ic('loop', 28, '#0f2b2a', 2.4)]), s.word(1, 'proxy', -.3), { anim: 'pop' })
  const lv = pill(1260, 500, 'logic v1', 'dark', [ic('list', 28, C.yellow, 2.4)])
  s.add(lv, s.word(1, 'logic', -.3), { anim: 'pop' })
  s.add(pill(1260, 600, 'swap the logic = upgrade', '', [ic('undo', 28, '#fff', 2.4)]), s.word(2, 'upgrade', -.3), { anim: 'pop' })
  s.add(pill(1260, 700, 'visible in its upgrade events', 'ghost', [ic('search', 28, '#4a4558', 2.4)]), s.word(4, 'upgrade events', -.3), { anim: 'pop' })
  s.add(pill(1000, 220, 'checked last month ≠ running today', 'dark', [ic('clock', 30, C.pink, 2.4)]), s.word(5, 'last month', -.3), { anim: 'pop' })
  const TU = s.word(2, 'Swapping', -.2)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(3, -.1), 1760, 930, { mood: 'confused', hop: true })
  B.key(s.cue(4, .3), 1760, 930, { mood: 'idle' })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) {
        const k = prog(t, TU, 1)
        ;[...bd.rooms.children].forEach((r, i) => { const on = k > (i + 1) / 7; r.style.background = on ? C.cyan : C.yellow })
        lv.lastChild.textContent = k >= 1 ? 'logic v2' : 'logic v1'
      }
      s.update(t)
    },
  }
}
