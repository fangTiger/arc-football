// 智能账户能做的事：别人替你付手续费 → 几步操作一次办完（授权 + 兑换）→ 账户事先设好规则就能换钥匙找回 → 要在丢钥匙之前设好 → 402：一把会原谅我的锁！
import { h, Scene } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('can', root)
  sectionTitle(s, 'What a smart account can do', s.start + .2)
  const c = (x, icon, col, title, sub, at) => s.add(card(x, 500, 420, 330, [h('div', { style: { padding: '34px 30px', textAlign: 'center' } }, ic(icon, 88, col, 2),
    h('div.chalk', { style: { fontSize: '44px', color: col, marginTop: '14px' } }, title), h('div', { style: { font: 'italic 700 28px var(--num)', color: '#6b6577', marginTop: '10px' } }, sub))], { tab: col }), at, { anim: 'up' })
  c(580, 'coin', C.cash, 'Fees paid for you', 'someone else covers gas', s.word(1, 'pay', -.3))
  c(1020, 'list', C.yellow, 'Several in one go', 'approve + swap together', s.word(2, 'bundle', -.3))
  c(1460, 'undo', C.cyan, 'Swap in a new key', 'recover, if set up for it', s.word(3, 'recover', -.4))
  s.add(pill(1020, 770, 'set it up before you lose the key', 'dark', [ic('clock', 30, C.yellow, 2.4)]), s.word(4, 'before', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1780, 930, { mood: 'idle' })
  B.key(s.cue(5, -.1), 1780, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
