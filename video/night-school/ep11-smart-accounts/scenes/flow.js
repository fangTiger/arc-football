// 流程：不是普通交易，而是一张“操作请求”UserOperation（写着我要做什么的纸条）→ 打包者 bundler 把一叠纸条送上大巴提交上链 → EntryPoint 先问过智能门锁，再执行
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle, busSVG } from '../../src/ui.js'
import { note, smartLock } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('flow', root)
  sectionTitle(s, 'The route', s.start + .2)
  const lbl = (x, text, col, at) => s.add(place(h('div', { style: { font: 'italic 700 32px var(--num)', color: col, letterSpacing: '2px' } }, text), x, 270), at, { anim: 'fade' })
  s.add(place(note('UserOperation: approve + swap', 230), 480, 480), s.word(1, 'UserOperation', -.4), { anim: 'pop' })
  lbl(480, '① REQUEST', C.yellow, s.word(1, 'request', -.3))
  s.add(pill(480, 680, 'a note: what you want done', 'ghost', [ic('mail', 28, '#4a4558', 2.4)]), s.word(2, 'note', -.3), { anim: 'pop' })
  const bus = place(busSVG(320, 'bundler'), 960, 470)
  s.add(bus, s.word(3, 'bundler', -.3), { anim: 'left' })
  lbl(960, '② BUNDLER', C.cyan, s.word(3, 'bundler', -.2))
  s.add(pill(960, 680, 'collects notes · submits on-chain', 'ghost', [ic('bus', 28, '#4a4558', 2.4)]), s.word(3, 'submits', -.3), { anim: 'pop' })
  const gate = place(h('div', { style: { display: 'flex', alignItems: 'center', gap: '18px' } },
    h('div', { style: { width: '170px', height: '240px', borderRadius: '90px 90px 10px 10px', background: '#3a4680', border: `6px solid ${C.validator}`, display: 'flex', alignItems: 'center', justifyContent: 'center', font: 'italic 700 28px var(--num)', color: '#fff', textAlign: 'center' } }, 'Entry', h('br'), 'Point'),
    smartLock(90)), 1440, 470)
  s.add(gate, s.word(4, 'EntryPoint', -.4), { anim: 'right' })
  lbl(1440, '③ ENTRYPOINT', C.validator, s.word(4, 'EntryPoint', -.2))
  s.add(pill(1440, 680, 'checks your lock → runs it', 'cyan', [ic('check', 30, '#0f2b2a', 3)]), s.word(4, 'lock', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
