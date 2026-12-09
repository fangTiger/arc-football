// 小 402 的傻问题：拎着美元去银行排长队（营业时间 9:00–17:00）→ 老师：在 Arc 上，美元币可以在链上直接换欧元币
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'
import { coin, EUR } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const O = s.word(1, 'Dollar', -.4)
  const bank = place(h('div', { style: { width: '360px', height: '300px', borderRadius: '18px 18px 0 0', background: '#2a3266', border: '5px solid #6f7aa8', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '18px' } },
    h('div.chalk', { style: { fontSize: '56px', color: '#f2efe6' } }, 'BANK'),
    h('div', { style: { padding: '6px 18px', borderRadius: '10px', background: '#1d2444', font: '600 28px Menlo, monospace', color: C.yellow } }, '9:00 – 17:00')), 520, 560)
  s.add(bank, s.start + .2, { out: O, anim: 'fade' })
  const queue = place(h('div', { style: { display: 'flex', gap: '26px' } }, ...Array.from({ length: 6 }, () => h('div', { style: { width: '46px', height: '110px', borderRadius: '22px 22px 8px 8px', background: 'rgba(255,255,255,.22)' } }))), 960, 640)
  s.add(queue, s.start + .4, { out: O, anim: 'fade' })
  s.add(pill(960, 820, 'line up · fees · wait', 'ghost', [ic('clock', 28, '#4a4558', 2.4)]), s.start + .8, { out: O, anim: 'pop' })
  // 链上直接换
  s.add(place(coin(200, 'USDC', C.usdc), 700, 520), s.word(1, 'Dollar', -.3), { anim: 'left' })
  s.add(place(h('div', { style: { font: '700 110px var(--num)', color: '#fff' } }, '⇄'), 960, 520), s.word(1, 'swap', -.2), { anim: 'pop' })
  s.add(place(coin(200, 'EURC', EUR), 1220, 520), s.word(1, 'euro', -.3), { anim: 'right' })
  s.add(pill(960, 760, 'on-chain', 'cyan', [ic('link', 30, '#0f2b2a', 2.4)]), s.word(1, 'on-chain', -.3), { anim: 'pop' })
  B.key(s.start, 1450, 900, { mood: 'confused', dur: .9 })
  B.key(s.cue(0, .3), 1450, 900, { mood: 'confused', shake: true })
  B.key(s.cue(1, .2), 1730, 930, { mood: 'idle', dur: .9 })
  B.key(s.word(1, 'on-chain'), 1730, 930, { mood: 'happy', hop: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(1, -.6), 200, 930, { mood: 'explain' })
  return { update: t => s.update(t) }
}
