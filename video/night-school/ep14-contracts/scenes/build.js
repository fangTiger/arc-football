// 盖房与交房：部署 = 盖楼；初始化 = 交房验收，第一批设置写进去，通常只做一次 → 很多合约会发 Initialized 事件 → 不是每个合约都发
import { h, Scene, place, prog } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { building } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('build', root)
  sectionTitle(s, 'Put it up, hand it over', s.start + .2)
  const bd = place(building(320), 760, 520)
  s.add(bd, s.cue(0, -.1), { anim: 'up' })
  s.add(pill(760, 820, 'deploy = put it up', 'ghost', [ic('arrowIn', 28, '#4a4558', 2.4)]), s.word(1, 'Deploying', -.3), { anim: 'pop' })
  const tag = place(h('div', { style: { padding: '10px 18px', borderRadius: '8px', background: C.ok, font: 'italic 700 30px var(--num)', color: '#fff', transform: 'rotate(-6deg)' } }, '✓ HANDED OVER'), 1000, 380)
  s.add(tag, s.word(1, 'handover', -.2), { anim: 'pop' })
  s.add(pill(1300, 520, 'first settings · usually just once', 'dark', [ic('stamp', 30, C.yellow, 2.4)]), s.word(1, 'settings', -.3), { anim: 'pop' })
  s.add(pill(1300, 620, 'event: Initialized', 'cyan', [ic('bell', 28, '#0f2b2a', 2.4)]), s.word(2, 'Initialized', -.3), { anim: 'pop' })
  s.add(pill(1300, 720, 'not every contract sends it', 'ghost', [ic('ban', 28, '#4a4558', 2.4)]), s.cue(3, -.1), { anim: 'pop' })
  const T0 = s.word(1, 'Deploying', -.2)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) { const k = prog(t, T0, 1.2); bd.dataset.tf = ` scale(${(.6 + .4 * k).toFixed(3)})`; bd.style.transformOrigin = '50% 100%' }
      s.update(t)
    },
  }
}
