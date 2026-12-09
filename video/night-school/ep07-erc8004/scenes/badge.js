// 工牌就是一个 NFT：登记 = 铸一个身份 NFT，指向一份资料，所有者随时可更新；402 想给自己打五星 → 所有者不能用同一个钱包给自己打分
import { h, Scene, place, prog } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'
import { badgeCard } from './badge-art.js'

export function build(root, { U, B }) {
  const s = new Scene('badge', root)
  sectionTitle(s, 'Your badge is an NFT', s.start + .2)
  const O = s.cue(2, -.3)
  const bd = place(h('div', {}, badgeCard(240, { id: 'NFT #8004', name: 'AGENT', col: C.cyan })), 620, 500)
  s.add(bd, s.word(0, 'mints', -.4), { out: O, anim: 'pop' })
  s.add(pill(620, 800, 'register() → mint an NFT', 'cyan', [ic('stamp', 30, '#0f2b2a', 2.4)]), s.word(0, 'NFT', -.2), { out: O, anim: 'pop' })
  const v1 = h('div', {}, 'name: Weather Bot'), v2 = h('div', {}, 'name: Weather Bot v2')
  const prof = card(1200, 500, 600, 300, [h('div', { style: { padding: '28px 36px', font: '600 30px/1.7 Menlo, monospace', color: '#1d1a26' } },
    h('div', { style: { font: 'italic 700 26px var(--num)', color: '#6b6577', letterSpacing: '2px' } }, 'PROFILE'), h('div', { style: { position: 'relative', height: '52px' } }, v1, v2), h('div', {}, 'skills: forecast'), h('div', {}, 'pay: x402'))], { tab: C.cyan })
  v2.style.position = v1.style.position = 'absolute'
  s.add(prof, s.word(1, 'profile', -.3), { out: O, anim: 'right' })
  const TU = s.word(1, 'update', -.1)
  s.add(pill(1200, 720, 'owner can update any time', '', [ic('undo', 28, '#fff', 2.4)]), TU, { out: O, anim: 'pop' })
  // 402 想给自己打五星
  const stars = place(h('div', { style: { font: '700 110px var(--num)', color: C.yellow, letterSpacing: '8px' } }, '★★★★★'), 960, 470)
  s.add(stars, s.cue(2, .1), { anim: 'pop' })
  s.add(place(h('div', {}, ic('cross', 260, C.pink, 3)), 960, 470), s.word(3, 'Nope', -.1), { anim: 'pop' })
  s.add(pill(960, 700, 'not from the owner’s own wallet', 'dark', [ic('ban', 30, C.pink, 2.4)]), s.word(3, 'wallet', -.3), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(2, .1), 1760, 930, { mood: 'happy', hop: true })
  B.key(s.word(3, 'Nope'), 1760, 930, { mood: 'confused', shake: true })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) { const k = prog(t, TU, .5); v1.style.opacity = String(1 - k); v2.style.opacity = String(k) }
      s.update(t)
    },
  }
}
