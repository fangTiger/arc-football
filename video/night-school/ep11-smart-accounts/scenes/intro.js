// 铜钥匙 vs 智能门锁：普通钱包是一把私钥，丢了又没备用就没了 → 智能账户是一个合约，规则自己定 → 像带人脸识别和紧急联系人的智能门锁 → Arc 上主要靠 ERC-4337
import { h, Scene, place } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'
import { brassKey, smartLock } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('intro', root)
  sectionTitle(s, 'Key or smart lock?', s.start + .2)
  const L = card(620, 520, 520, 460, [h('div', { style: { padding: '30px', textAlign: 'center' } },
    h('div.chalk', { style: { fontSize: '44px', color: '#c99a12' } }, 'Plain wallet'),
    h('div', { style: { display: 'flex', justifyContent: 'center', margin: '40px 0' } }, brassKey(240)),
    h('div', { style: { font: 'italic 700 32px var(--num)', color: '#1d1a26' } }, 'one private key'),
    h('div', { style: { font: 'italic 600 28px var(--num)', color: '#6b6577', marginTop: '8px' } }, 'lose it with no spare → gone'))], { tab: '#c99a12' })
  s.add(L, s.cue(0, -.1), { anim: 'left' })
  const R = card(1240, 520, 560, 460, [h('div', { style: { padding: '24px 30px', display: 'flex', gap: '24px', alignItems: 'center' } },
    smartLock(150),
    h('div', {}, h('div.chalk', { style: { fontSize: '44px', color: C.cyan } }, 'Smart account'),
      h('div', { style: { font: 'italic 700 30px var(--num)', color: '#1d1a26', margin: '14px 0 6px' } }, 'a contract · your rules'),
      ...['face ID', 'emergency contacts', 'rules panel'].map(t => h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', font: 'italic 600 26px var(--num)', color: '#6b6577', margin: '8px 0' } }, ic('check', 24, C.ok, 3), t))))], { tab: C.cyan })
  s.add(R, s.word(1, 'contract', -.3), { anim: 'right' })
  s.add(pill(960, 830, 'on Arc, mainly ERC-4337', 'dark', [ic('tag', 30, C.cyan, 2.4)]), s.word(3, '4337', -.4), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.word(2, 'smart'), 1760, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
