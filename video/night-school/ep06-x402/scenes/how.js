// 怎么运作：代理要天气 → 服务器回 402 先付一点 USDC → 代理签一份付款授权（签名，不是交易）→ 通常由 facilitator 替它投币上链、代理不用备 gas → 服务器交货
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('how', root)
  sectionTitle(s, 'How x402 works', s.start + .2)
  const head = (x, text, icon, col) => place(h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', font: 'italic 700 34px var(--num)', color: col, letterSpacing: '3px' } }, ic(icon, 40, col, 2.4), text), x, 250)
  s.add(head(620, 'AGENT', 'chat', C.cyan), s.word(0, 'agent', -.2), { anim: 'fade' })
  s.add(head(1300, 'SERVER', 'list', C.pink), s.word(0, 'server', -.2), { anim: 'fade' })
  const msg = (x, y, text, bg, fg, icon) => place(h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 28px', borderRadius: '20px', background: bg, color: fg, font: 'italic 700 32px var(--num)', whiteSpace: 'nowrap', boxShadow: '0 10px 26px rgba(0,0,0,.25)' } }, icon ? ic(icon, 32, fg, 2.4) : null, text), x, y)
  s.add(msg(700, 340, 'GET /weather, please', '#fbfaf6', '#1d1a26', 'chat'), s.word(0, 'weather', -.3), { anim: 'left' })
  s.add(msg(1220, 440, '402 · pay a little USDC first', C.pink, '#fff', 'coin'), s.word(1, '402', -.2), { anim: 'right' })
  s.add(msg(700, 540, 'signed authorization · not a transaction', '#fbfaf6', '#1d1a26', 'stamp'), s.word(2, 'signs', -.2), { anim: 'left' })
  s.add(msg(960, 640, 'facilitator drops the coin in · no gas for the agent', C.yellow, '#2b2340', 'coin'), s.word(3, 'facilitator', -.2), { anim: 'up' })
  s.add(msg(1220, 740, '200 · sunny, 22°C ☀', C.ok, '#fff', 'check'), s.word(4, 'hands', -.2), { anim: 'right' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.word(1, '402'), 1730, 930, { mood: 'confused', shake: true })
  B.key(s.cue(5, -.1), 1730, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
