// 清算线：吓人的部分 → 没有期限，价格和利息说了算 → 抵押物一跌，借款占比变大 → 示例：100 美元 cirBTC 借 70，跌约 19% 碰到 86% → 清算人还债拿抵押加奖励 → 402：比特币没了？→ 可能全部 → 利率、预言机、代码也是风险
import { h, Scene, place, prog, lerp } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { coin, BTC } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('liquidation', root)
  sectionTitle(s, 'The liquidation line', s.start + .2)
  // 横向刻度：借款 ÷ 抵押物价值，红线在 86%
  const bar = h('div', { style: { position: 'relative', width: '1000px', height: '70px', borderRadius: '35px', background: '#141a33', border: '5px solid #4a5590', overflow: 'hidden' } })
  const fill = h('div', { style: { position: 'absolute', left: 0, top: 0, bottom: 0, background: C.yellow } })
  bar.append(fill)
  const wrap = h('div', { style: { position: 'relative' } }, bar,
    h('div', { style: { position: 'absolute', left: '860px', top: '-30px', width: '8px', height: '130px', background: C.fire, borderRadius: '4px' } }),
    h('div', { style: { position: 'absolute', left: '800px', top: '-80px', font: 'italic 700 34px var(--num)', color: C.fire } }, 'line 86%'))
  const pct = h('div', { style: { position: 'absolute', left: '0', top: '90px', font: 'italic 700 34px var(--num)', color: '#f2efe6' } }, 'loan / collateral 70%')
  wrap.append(pct)
  s.add(place(wrap, 1000, 420), s.word(0, 'Every', -.2), { anim: 'fade' })
  const cn = place(coin(150, 'cirBTC', BTC), 620, 680)
  s.add(cn, s.word(2, 'price', -.4), { anim: 'pop' })
  s.add(pill(1000, 250, 'no deadline · price + interest decide', 'ghost', [ic('clock', 28, '#4a4558', 2.4)]), s.word(1, 'deadline', -.3), { out: s.cue(3, -.1), anim: 'pop' })
  s.add(pill(1000, 250, 'EXAMPLE · $70 loan on $100 cirBTC', 'ghost', [ic('list', 28, '#4a4558', 2.4)]), s.cue(3, -.1), { out: s.cue(4, -.1), anim: 'pop' })
  s.add(pill(1080, 680, 'liquidator repays · takes collateral + bonus', 'dark', [ic('flame', 30, C.fire, 2.4)]), s.word(4, 'liquidator', -.3), { out: s.cue(6, -.1), anim: 'pop' })
  s.add(pill(1080, 680, 'some of it, maybe all of it', 'dark', [ic('ban', 30, C.pink, 2.4)]), s.cue(6, -.1), { out: s.cue(7, -.1), anim: 'pop' })
  s.add(pill(1080, 680, 'rates move · oracles · code bugs = risks too', 'dark', [ic('shield', 30, C.yellow, 2.4)]), s.word(7, 'Rates', -.3), { anim: 'pop' })
  const TF = s.word(2, 'falls', -.2), TX = s.word(3, 'drops', -.2), TL = s.word(4, 'Cross', -.2)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(5, -.1), 1760, 930, { mood: 'confused', shake: true })
  B.key(s.cue(7), 1760, 930, { mood: 'idle' })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) {
        // 借款占比：70% → 78%（价格下跌）→ 86%（示例碰线）→ 越线
        const r = lerp(.70, .78, prog(t, TF, 1.4)) + .08 * prog(t, TX, 2.4) + .05 * prog(t, TL, .8)
        fill.style.width = (r * 100).toFixed(1) + '%'
        fill.style.background = r >= .86 ? C.fire : C.yellow
        pct.textContent = 'loan / collateral ' + Math.round(r * 100) + '%'
        const shrink = 1 - .2 * (prog(t, TF, 1.4) * .5 + prog(t, TX, 2.4) * .5)
        const eaten = prog(t, TL + .4, 1)
        cn.dataset.tf = ` scale(${(shrink * (1 - .45 * eaten)).toFixed(3)})`
      }
      s.update(t)
    },
  }
}
