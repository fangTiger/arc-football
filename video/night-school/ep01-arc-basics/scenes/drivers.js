// 谁来开车：谁都能用 Arc，但出块要事先批准的验证者（示意环）→ 方向盘按顺序轮转 → 小 402 想花 0.006 USDC 买名额被弹回
import { h, Scene, svgLayer, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'

const N = 10, CX = 960, CY = 520, R = 230
export function build(root, { U, B }) {
  const s = new Scene('drivers', root)
  sectionTitle(s, 'Then, who drives', s.cue(0, -.2))
  const o1 = s.cue(2, -.3)
  s.add(pill(960, 430, 'Use Arc: anyone', 'cyan', [ic('check', 30, '#0f2b2a', 3)]), s.word(1, 'Anyone', -.1), { out: o1, anim: 'pop' })
  s.add(pill(960, 560, 'Build blocks: not just anyone', '', [ic('ban', 30, '#fff', 2.6)]), s.word(1, 'builds', -.2), { out: o1, anim: 'pop' })
  const links = svgLayer(1920, 1080, '<line class="lk" stroke="#ffd23f" stroke-width="6" stroke-linecap="round" opacity="0"/>')
  s.add(links, s.cue(3, -.1), { anim: 'fade' })
  const seats = []
  for (let k = 0; k < N; k++) {
    const a = -Math.PI / 2 + k * 2 * Math.PI / N, x = CX + R * Math.cos(a), y = CY + R * Math.sin(a)
    const el = place(h('div', { style: { width: '84px', height: '84px', borderRadius: '50%', background: '#fbfaf6', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(0,0,0,.35)' } }, ic('users', 46, C.validator, 2.2)), x, y)
    s.add(el, s.word(2, 'Validators', k * .06), { anim: 'pop' })
    seats.push({ el, x, y })
  }
  const wheel = place(h('div', {}, ic('wheel', 120, C.yellow, 1.8)), CX, CY)
  s.add(wheel, s.word(3, 'turns', -.2), { anim: 'pop' })
  s.add(h('div', { style: { position: 'absolute', left: '1150px', top: '800px', font: 'italic 500 22px var(--num)', color: 'rgba(255,255,255,.5)' } }, 'illustration'), s.word(2, 'Validators'), { anim: 'fade' })
  s.add(pill(960, 860, 'approved in advance · known identities', 'ghost', [ic('shield', 32, C.validator, 2.2)]), s.word(2, 'approved', -.2), { out: s.cue(4, -.2), anim: 'pop' })
  s.add(pill(960, 860, 'Turns rotate · not for sale', '', [ic('loop', 30, '#fff', 2.6)]), s.word(5, 'rotate', -.2), { anim: 'pop' })

  const TR = s.word(3, 'turns', -.2)
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle', dur: .4 })
  B.key(s.cue(4, -.7), 1500, 930, { mood: 'idle', dur: .7 })
  B.key(s.word(5, 'Nope'), 1730, 930, { mood: 'confused', dur: .6 })
  return {
    update(t) {
      if (!s.update(t)) return
      const on = t >= TR ? Math.floor((t - TR) / .5) % N : -1
      seats.forEach((st, k) => { st.el.style.boxShadow = k === on ? `0 0 0 6px ${C.yellow}, 0 0 34px ${C.yellow}` : '0 8px 20px rgba(0,0,0,.35)' })
      const lk = links.querySelector('.lk')
      if (on >= 0) { const st = seats[on]; lk.setAttribute('x1', CX); lk.setAttribute('y1', CY); lk.setAttribute('x2', st.x); lk.setAttribute('y2', st.y); lk.setAttribute('opacity', .8) }
      wheel.dataset.tf = ` rotate(${on >= 0 ? on * 36 : 0}deg)`
    },
  }
}
