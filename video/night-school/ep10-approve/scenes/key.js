// 授权 = 交钥匙：合约不能自己动你的币 → 先授权“最多花这么多”→ 像把家门钥匙交给保洁阿姨 → 方便，你不在她也能干活
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { keySVG, tagEl } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('key', root)
  sectionTitle(s, 'Approve = hand over a key', s.start + .2)
  const door = place(h('div', { style: { width: '260px', height: '400px', borderRadius: '18px 18px 0 0', background: '#6f5a3a', border: '8px solid #8a6a44', position: 'relative' } },
    h('div', { style: { position: 'absolute', right: '28px', top: '190px', width: '26px', height: '26px', borderRadius: '50%', background: C.yellow } })), 560, 520)
  s.add(door, s.cue(0, -.1), { anim: 'fade' })
  s.add(pill(560, 790, 'your coins', 'cyan', [ic('coin', 30, '#0f2b2a', 2.4)]), s.word(0, 'coins', -.3), { anim: 'pop' })
  s.add(place(h('div', {}, ic('ban', 140, C.pink, 3)), 560, 520), s.word(0, 'touch', -.2), { out: s.cue(1, -.1), anim: 'pop' })
  s.add(place(keySVG(240, C.yellow), 1020, 470), s.word(1, 'approve', -.3), { anim: 'left' })
  s.add(place(tagEl('up to 50 USDC'), 1020, 580), s.word(1, 'much', -.3), { anim: 'pop' })
  const cleaner = place(h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' } },
    h('div', { style: { width: '70px', height: '70px', borderRadius: '50%', background: '#f2c9a0' } }), h('div', { style: { width: '110px', height: '150px', borderRadius: '30px 30px 10px 10px', background: C.cyan } })), 1420, 520)
  s.add(cleaner, s.word(2, 'cleaner', -.3), { anim: 'right' })
  s.add(pill(1420, 760, 'the contract', 'ghost', [ic('list', 28, '#4a4558', 2.4)]), s.word(2, 'cleaner', -.1), { anim: 'pop' })
  s.add(pill(1020, 860, 'handy: works while you’re away', '', [ic('check', 30, '#fff', 3)]), s.word(3, 'Handy', -.2), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
