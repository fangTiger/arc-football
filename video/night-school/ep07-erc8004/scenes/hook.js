// 小 402 的傻问题：“我在链上登记身份了，这下大家都信任我了吧？”→ 老师：身份只说你是谁 → 你胸前本来就挂着工牌
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'
import { badgeCard } from './badge-art.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const b = place(h('div', {}, badgeCard(220, { id: '#402', name: 'ME!', col: C.pink })), 720, 480)
  s.add(b, s.word(0, 'registered', -.3), { out: s.cue(2, .6), anim: 'pop' })
  s.add(pill(720, 780, 'trusted?', 'ghost', [ic('search', 28, '#4a4558', 2.4)]), s.cue(1, .1), { out: s.cue(2, .6), anim: 'pop' })
  const who = pill(760, 420, 'ID = who you are', 'cyan', [ic('tag', 30, '#0f2b2a', 2.4)])
  const good = pill(1160, 560, 'how good you are = ?', '', [ic('search', 30, '#fff', 2.4)])
  s.add(who, s.word(2, 'who', -.2), { out: s.cue(3, -.1), anim: 'pop' })
  s.add(good, s.word(2, 'good', -.2), { out: s.cue(3, -.1), anim: 'pop' })
  s.add(pill(1180, 560, 'you ARE a badge', 'cyan', [ic('tag', 30, '#0f2b2a', 2.4)]), s.word(3, 'badge', -.3), { anim: 'pop' })

  B.key(s.start, 1180, 900, { mood: 'happy', dur: .9 })
  B.key(s.cue(0, .2), 1180, 900, { mood: 'happy', hop: true })
  B.key(s.cue(2, .3), 1180, 900, { mood: 'confused', shake: true })
  B.key(s.word(3, 'badge', .2), 1180, 900, { mood: 'happy', hop: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(2, -.8), 360, 930, { mood: 'explain', dur: .9 })
  return { update: t => s.update(t) }
}
