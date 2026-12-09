// 三个注册表：身份 = 工牌（你是谁）、声誉 = 点评网站（别人怎么说）、验证 = 质检报告（有没有人核验）；验证者可能重跑或核对证明
import { h, Scene } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('intro', root)
  sectionTitle(s, 'Three registries', s.start + .2)
  s.add(pill(960, 230, 'ERC-8004 (draft) · on-chain ID for AI agents', 'dark', [ic('tag', 30, C.cyan, 2.4)]), s.word(0, 'standard', -.3), { anim: 'pop' })
  const reg = (x, icon, col, name, as, q, i, w) => {
    const c = card(x, 520, 420, 380, [h('div', { style: { padding: '30px 34px', textAlign: 'center' } },
      ic(icon, 90, col, 2),
      h('div.chalk', { style: { fontSize: '50px', color: col, marginTop: '10px' } }, name),
      h('div', { style: { font: 'italic 700 34px var(--num)', color: '#1d1a26', marginTop: '10px' } }, as),
      h('div', { style: { font: 'italic 600 28px var(--num)', color: '#6b6577', marginTop: '8px' } }, q))], { tab: col })
    s.add(c, s.word(i, w, -.3), { anim: 'up' })
  }
  reg(580, 'tag', C.cyan, 'Identity', 'work badge', 'who you are', 2, 'Identity')
  reg(1020, 'chat', C.yellow, 'Reputation', 'review site', 'what others say', 3, 'Reputation')
  reg(1460, 'stamp', C.validator, 'Validation', 'inspection report', 'was the work checked?', 4, 'Validation')
  s.add(pill(1460, 780, 're-run the work · or check a proof', 'ghost', [ic('loop', 28, '#4a4558', 2.4)]), s.word(5, 're-run', -.2), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.word(3, 'review'), 1760, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
