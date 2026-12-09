// Permit2 = 前台 + 临时门禁卡：Permit2 是 Arc 上通用的授权合约 → 先给它授权一次（常不限额）→ 它是前台，大钥匙在它那儿
// → 各应用拿带额度和过期时间的签名门禁卡 → 通常到点失效 → 签卡不花 gas，容易不看就签，还是要看
import { h, Scene, place } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'
import { keySVG, passCard } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('permit2', root)
  sectionTitle(s, 'Permit2: a front desk', s.start + .2)
  const desk = card(620, 520, 520, 340, [h('div', { style: { padding: '28px 34px', textAlign: 'center' } },
    h('div.chalk', { style: { fontSize: '48px', color: C.validator } }, 'Permit2'),
    h('div', { style: { font: 'italic 700 28px var(--num)', color: '#6b6577', marginTop: '6px' } }, 'shared approval contract on Arc'),
    h('div', { style: { display: 'flex', justifyContent: 'center', marginTop: '26px' } }, keySVG(200, C.fire, true)),
    h('div', { style: { font: 'italic 700 26px var(--num)', color: '#1d1a26', marginTop: '6px' } }, 'one approval to Permit2 · often unlimited'))], { tab: C.validator })
  s.add(desk, s.word(0, 'shared', -.3), { anim: 'up' })
  s.add(pill(620, 760, 'front desk holds the big key', 'dark', [ic('lock', 30, C.yellow, 2.4)]), s.word(2, 'desk', -.3), { anim: 'pop' })
  const cards = place(h('div', { style: { display: 'flex', gap: '22px' } }, passCard(210, 'APP A'), passCard(210, 'APP B'), passCard(210, 'APP C')), 1320, 450)
  s.add(cards, s.word(3, 'pass', -.3), { anim: 'right' })
  s.add(pill(1320, 600, 'signed · limit · expiry', 'cyan', [ic('stamp', 30, '#0f2b2a', 2.4)]), s.word(3, 'expiry', -.3), { anim: 'pop' })
  s.add(pill(1320, 690, 'usually stops working on its own', 'ghost', [ic('clock', 28, '#4a4558', 2.4)]), s.word(4, 'stops', -.3), { anim: 'pop' })
  s.add(pill(1320, 800, 'no gas to sign → read it anyway', '', [ic('eye', 30, '#fff', 2.4)]), s.word(5, 'Read', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.word(4, 'temporary'), 1760, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
