// 保险箱四步：录单 → 询价方放币 → 报价方放另一种币 → 开箱、双方各拿走对方的币；要么一起结算，要么都不结算
import { h, Scene, place, prog, lerp, easeInOut } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { coin, safe, EUR } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('escrow', root)
  sectionTitle(s, 'A safe in the middle', s.start + .2)
  const sf = place(safe(300), 960, 520)
  s.add(sf, s.word(0, 'safe', -.3), { anim: 'pop' })
  s.add(pill(520, 300, 'asked for the quote', 'ghost', [ic('chat', 28, '#4a4558', 2.4)]), s.cue(2, -.1), { anim: 'pop' })
  s.add(pill(1400, 300, 'gave the quote', 'ghost', [ic('chat', 28, '#4a4558', 2.4)]), s.cue(3, -.1), { anim: 'pop' })
  // 四步条
  const steps = ['recorded', 'side A funds', 'side B funds', 'settled']
  const chips = steps.map((t, i) => h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 22px', borderRadius: '999px', background: 'rgba(255,255,255,.1)', color: 'rgba(255,255,255,.5)', font: 'italic 700 28px var(--num)' } }, h('span', { style: { width: '34px', height: '34px', borderRadius: '50%', background: 'rgba(255,255,255,.2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#fff' } }, String(i + 1)), t))
  const bar = place(h('div', { style: { display: 'flex', gap: '18px' } }, ...chips), 960, 800)
  s.add(bar, s.cue(1, -.2), { anim: 'up' })
  const T = [s.cue(1, -.05), s.cue(2, -.05), s.cue(3, -.05), s.cue(4, -.05)]
  // 两枚硬币：先各自走进保险箱，开箱后交换到对面
  const cA = place(coin(130, 'USDC', C.usdc), 520, 520), cB = place(coin(130, 'EURC', EUR), 1400, 520)
  s.add(cA, s.cue(2, -.3), { anim: 'pop' }); s.add(cB, s.cue(3, -.3), { anim: 'pop' })
  s.add(pill(960, 900, 'both settle together, or not at all', 'cyan', [ic('lock', 30, '#0f2b2a', 2.4)]), s.word(5, 'together', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(6, -.1), 1760, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) {
        chips.forEach((c, i) => { const on = t >= T[i]; c.style.background = on ? (i === 3 ? C.ok : C.cyan) : 'rgba(255,255,255,.1)'; c.style.color = on ? '#0f2b2a' : 'rgba(255,255,255,.5)' })
        // A：走进（第 2 步）→ 开箱后去右边；B：走进（第 3 步）→ 开箱后去左边
        const inA = easeInOut(prog(t, T[1] + .3, .9)), inB = easeInOut(prog(t, T[2] + .3, .9)), out = easeInOut(prog(t, T[3] + .4, 1.1))
        const xA = out > 0 ? lerp(960, 1400, out) : lerp(520, 960, inA), xB = out > 0 ? lerp(960, 520, out) : lerp(1400, 960, inB)
        const hide = (k, o) => (k >= 1 && o === 0) ? .25 : 1
        cA.dataset.tf = ` translateX(${(xA - 520).toFixed(1)}px)`; cA.style.opacity = String(hide(inA, out))
        cB.dataset.tf = ` translateX(${(xB - 1400).toFixed(1)}px)`; cB.style.opacity = String(hide(inB, out))
        sf.dial.setAttribute('transform', `rotate(${(prog(t, T[3], .6) * 180).toFixed(1)} 150 130)`)
      }
      s.update(t)
    },
  }
}
