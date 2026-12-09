// 城里实拍：生产站真实录屏，先出块议事厅（议事槌跳向提议者），再钟楼（每格一个区块、晴天 = 路很空）
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const TA = s.cue(0, -.1), TB = s.cue(2, -.25)
  // 录屏放进白色圆角框；zoom/origin 用来把主体放大到画框中央
  const frame = (src, at, zoom, origin) => {
    const v = h('video', { src, muted: '', playsinline: '', preload: 'auto', style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: `scale(${zoom})`, transformOrigin: origin } })
    v.dataset.at = at
    const inner = h('div', { style: { width: '100%', height: '100%', overflow: 'hidden', borderRadius: '18px' } }, v)
    return { v, el: place(h('div.card', { style: { width: '1136px', height: '640px', padding: '12px', background: '#fbfaf6' } }, inner), 960, 530) }
  }
  const A = frame('assets/ep01-arc-basics/council.mp4', TA, 1.12, '45% 55%')
  const Bc = frame('assets/ep01-arc-basics/clock.mp4', TB, 1.4, '72% 42%')
  s.add(A.el, TA, { out: TB + .1, anim: 'fade' })
  s.add(Bc.el, TB, { anim: 'fade' })
  s.add(pill(560, 240, 'LIVE · Night City', '', [h('span', { style: { width: '14px', height: '14px', borderRadius: '50%', background: '#fff', boxShadow: '0 0 10px #fff', display: 'inline-block' } })]), s.word(0, 'right now', -.2), { anim: 'pop' })
  s.add(pill(1300, 850, 'Block Council · 出块议事厅', 'dark', [ic('users', 30, C.validator, 2.2)]), s.word(1, 'Block', -.2), { out: TB, anim: 'pop' })
  s.add(pill(1300, 850, 'Clock Tower · 钟楼', 'dark', [ic('clock', 30, C.cyan, 2.4)]), TB + .2, { anim: 'pop' })
  s.add(pill(700, 850, 'clear skies = an open road', 'cyan'), s.word(3, 'clear', -.2), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  B.key(s.word(3, 'open'), 1750, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
