// 房产证：只有拿房产证的人能装修 → 升级权通常在所有者或管理员，有时是多签或时间锁 → 可以转给别人，也可以放弃（renounce）→ “永远改不了”不一定对：看是不是代理、升级权在谁手里
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle, card } from '../../src/ui.js'
import { deed } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('owner', root)
  sectionTitle(s, 'Who holds the deed?', s.start + .2)
  s.add(place(deed(260, 'OWNER'), 620, 430), s.word(0, 'deed', -.3), { anim: 'pop' })
  s.add(pill(1120, 340, 'owner · admin · multisig · timelock', 'dark', [ic('users', 30, C.cyan, 2.4)]), s.word(1, 'owner', -.3), { anim: 'pop' })
  s.add(pill(1120, 430, 'hand it over', 'ghost', [ic('arrowOut', 28, '#4a4558', 2.4)]), s.word(2, 'handed', -.3), { anim: 'pop' })
  s.add(pill(1120, 510, 'give it up = renounce', 'ghost', [ic('ban', 28, '#4a4558', 2.4)]), s.word(2, 'renouncing', -.3), { anim: 'pop' })
  const chk = card(960, 720, 760, 180, [h('div', { style: { padding: '24px 34px' } },
    h('div', { style: { font: 'italic 700 32px var(--num)', color: '#1d1a26', marginBottom: '10px' } }, '“Can never change”? Check:'),
    ...[['Is it a proxy?', 'proxy'], ['Who holds the upgrade rights?', 'rights']].map(([t]) => h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', font: 'italic 600 28px var(--num)', color: '#4a4558' } }, ic('search', 26, C.pink, 3), t)))], { tab: C.pink })
  s.add(chk, s.cue(3, -.1), { anim: 'up' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
