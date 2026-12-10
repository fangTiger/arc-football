// 一行记录里有什么：类型邮票（刷卡、网购、ATM、银行转账……）→ 币种邮戳（EUR、USD、GBP、SGD、AUD……）→ 402：我的咖啡也上链了？→ 只有用这类卡才上链；没有名字但有地址、可能被关联 → 本片只看总数
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('record', root)
  sectionTitle(s, 'What one line says', s.start + .2)
  const stamp = (t, col) => h('div', { style: { padding: '14px 20px', border: `4px dashed ${col}`, borderRadius: '8px', background: '#fbfaf6', font: 'italic 700 30px var(--num)', color: col } }, t)
  // 开场先放一行账单，念到“shop”时换成类型邮票
  const row = h('div', { style: { display: 'flex', gap: '48px', padding: '22px 40px', borderRadius: '16px', background: '#fbfaf6', boxShadow: '0 12px 30px rgba(0,0,0,.35)', font: '700 34px Menlo, monospace', color: '#1d1a26' } },
    h('span', {}, 'Card · shop'), h('span', { style: { color: C.validator } }, 'EUR'), h('span', {}, '3.00'))
  s.add(place(row, 960, 480), s.start + .3, { out: s.word(0, 'shop', -.4), anim: 'pop' })
  const types = [['Shop', C.pink], ['Online', C.validator], ['ATM', C.fire], ['Bank transfer', C.usdc], ['…more', '#6b6577']]
  types.forEach(([t, c], i) => s.add(place(stamp(t, c), 520 + i * 230, 360), s.word(0, i < 4 ? ['shop', 'online', 'cash machine', 'bank transfer'][i] : 'more', -.3), { anim: 'pop' }))
  const cur = ['EUR', 'USD', 'GBP', 'SGD', 'AUD']
  cur.forEach((c, i) => s.add(place(h('div', { style: { width: '120px', height: '120px', borderRadius: '50%', border: `6px solid ${C.cyan}`, display: 'flex', alignItems: 'center', justifyContent: 'center', font: '700 32px Menlo, monospace', color: C.cyan, transform: `rotate(${-10 + i * 5}deg)` } }, c), 560 + i * 200, 560), s.word(1, ['euros', 'dollars', 'pounds', 'Singapore', 'Australian'][i], -.3), { anim: 'pop' }))
  s.add(pill(960, 740, 'this kind of card only · no names · addresses can be linked', 'dark', [ic('eye', 30, C.yellow, 2.4)]), s.cue(3, -.1), { out: s.cue(4, -.1), anim: 'pop' })
  s.add(pill(960, 740, 'this video: totals only', 'cyan', [ic('shield', 30, '#0f2b2a', 2.4)]), s.cue(4, -.1), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(2, -.1), 1760, 930, { mood: 'confused', hop: true })
  B.key(s.cue(4, .2), 1760, 930, { mood: 'idle' })
  return { update: t => s.update(t) }
}
