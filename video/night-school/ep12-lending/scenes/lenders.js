// 钱从哪来：402 问借的是谁的 USDC → 存款人往当铺的现金池存 USDC，收利息 → 被借走的比例叫利用率 → 大多数市场利用率越高利率越高
import { h, Scene, place, prog } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('lenders', root)
  sectionTitle(s, 'Where the money comes from', s.start + .2)
  const tank = h('div', { style: { position: 'relative', width: '300px', height: '400px', borderRadius: '20px', border: `6px solid ${C.usdc}`, overflow: 'hidden', background: '#141a33' } })
  const lent = h('div', { style: { position: 'absolute', left: 0, right: 0, top: 0, background: 'rgba(255,79,163,.55)' } })
  const left = h('div', { style: { position: 'absolute', left: 0, right: 0, bottom: 0, background: 'rgba(79,149,245,.7)' } })
  tank.append(left, lent)
  s.add(place(tank, 820, 500), s.word(1, 'pool', -.3), { anim: 'pop' })
  s.add(pill(820, 760, 'cash pool · USDC', 'cyan', [ic('coin', 28, '#0f2b2a', 2.4)]), s.word(1, 'pool', -.1), { anim: 'pop' })
  s.add(pill(1300, 380, 'depositors earn interest', '', [ic('users', 28, '#fff', 2.4)]), s.word(1, 'interest', -.3), { anim: 'pop' })
  const pct = place(h('div', { style: { font: 'italic 700 64px var(--num)', color: C.pink } }, 'utilization 0%'), 1300, 500)
  s.add(pct, s.word(2, 'utilization', -.3), { anim: 'pop' })
  const rate = place(h('div', { style: { font: 'italic 700 48px var(--num)', color: C.yellow } }, 'rate ▲'), 1300, 600)
  s.add(rate, s.word(3, 'rate', -.3), { anim: 'pop' })
  s.add(pill(1300, 700, 'in most markets: tighter = pricier', 'ghost', [ic('flame', 28, '#4a4558', 2.4)]), s.word(3, 'Scarce', -.3), { anim: 'pop' })
  const TU = s.word(2, 'utilization', -.2), TR = s.word(3, 'higher', -.3)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'confused', shake: true })
  B.key(s.cue(1), 1760, 930, { mood: 'idle' })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) {
        const u = .25 + prog(t, TU, 1.2) * .2 + prog(t, TR, 2) * .45
        lent.style.height = (u * 100).toFixed(1) + '%'; left.style.height = ((1 - u) * 100).toFixed(1) + '%'
        pct.firstChild.textContent = 'utilization ' + Math.round(u * 100) + '%'
        rate.firstChild.textContent = 'rate ' + '▲'.repeat(1 + Math.round(u * 3))
      }
      s.update(t)
    },
  }
}
