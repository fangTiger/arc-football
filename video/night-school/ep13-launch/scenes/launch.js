// 一次发射（复印机，和传单比喻统一）：发币人调用发射合约 → 零地址凭空冒出新币 → 10 亿枚，一小撮进没人能动的地址，其余给发币人 → 约 5 秒后进池子，几秒后有人买 → 地址大多以 7777 结尾，像同号段车牌 → 但谁都能磨出 7777
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { flyer, copier, shredder } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('launch', root)
  sectionTitle(s, 'One launch, step by step', s.start + .2)
  s.add(place(copier(260), 520, 470), s.word(1, 'launch contract', -.3), { anim: 'pop' })
  s.add(pill(520, 640, 'launch contract', 'ghost', [ic('bolt', 28, '#4a4558', 2.4)]), s.word(1, 'launch contract', -.1), { anim: 'pop' })
  s.add(pill(520, 290, 'from 0x000…0 = brand new', 'cyan', [ic('arrowOut', 28, '#0f2b2a', 2.4)]), s.word(1, 'zero', -.3), { anim: 'pop' })
  const stackEl = place(h('div', { style: { position: 'relative', width: '200px', height: '170px' } },
    ...[0, 1, 2, 3].map(k => { const f = flyer('NEW COIN', C.pink, 170, -4 + k * 3); f.style.position = 'absolute'; f.style.left = k * 6 + 'px'; f.style.top = k * 6 + 'px'; return f })), 860, 460)
  s.add(stackEl, s.word(2, 'billion', -.3), { anim: 'left' })
  s.add(pill(860, 640, '1,000,000,000 tokens', 'dark', [ic('stamp', 30, C.yellow, 2.4)]), s.word(2, 'billion', -.1), { anim: 'pop' })
  s.add(place(shredder(130), 1140, 330), s.word(2, 'sliver', -.3), { anim: 'pop' })
  s.add(pill(1140, 440, 'a sliver → dead address', 'ghost'), s.word(2, 'dead', -.3), { anim: 'pop' })
  s.add(pill(1180, 540, 'the rest → the creator', '', [ic('users', 28, '#fff', 2.4)]), s.word(2, 'rest', -.3), { anim: 'pop' })
  s.add(pill(1400, 640, '~5 s → into a pool · buying begins', 'cyan', [ic('coin', 28, '#0f2b2a', 2.4)]), s.word(3, 'pool', -.3), { out: s.cue(4, -.1), anim: 'pop' })
  s.add(place(h('div', { style: { padding: '12px 26px', borderRadius: '10px', background: '#fff6c9', border: '5px solid #2b2340', font: '700 44px Menlo, monospace', color: '#2b2340' } }, '0x…7777'), 1400, 640), s.word(4, '7777', -.3), { anim: 'pop' })
  s.add(pill(1400, 760, 'anyone can grind this · proves nothing', 'dark', [ic('ban', 30, C.pink, 2.4)]), s.word(5, 'anyone', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.word(4, 'plates'), 1760, 930, { mood: 'happy', hop: true })
  B.key(s.cue(5, .3), 1760, 930, { mood: 'confused' })
  return { update: t => s.update(t) }
}
