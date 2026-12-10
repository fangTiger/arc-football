// 离谱真数据（主网，2026-12-06，经 ERC-4337 EntryPoint）：每分钟约 7 次 UserOperation → 约每两分半钟新开一个智能账户
import { Scene } from '../../src/core.js'
import { pill, sectionTitle, dataBox } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('data', root)
  sectionTitle(s, 'Real numbers', s.cue(0, -.2))
  s.add(pill(830, 145, 'ARC MAINNET', 'dark'), s.word(0, 'real', -.2), { anim: 'pop' })
  s.add(dataBox(640, 460, 620, { n: '≈ 7 / min', d: 'UserOperations', x: 'via the ERC-4337 EntryPoint', s: 'Arc mainnet · Dec 6, 2026' }), s.word(0, 'numbers', -.2))
  s.add(dataBox(1280, 460, 620, { n: '≈ 1 / 2.5 min', d: 'new smart accounts', x: 'via the ERC-4337 EntryPoint', s: 'Arc mainnet · Dec 6, 2026' }), s.cue(2, -.1))
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.cue(2, .3), 1730, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
