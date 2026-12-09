// 小 402 的傻问题：推出一台玩具印钞机往外吐 USDC → 老师：只有 Circle 批准的铸造方才能铸造，印钞机被盖上禁止章
import { h, Scene, place, prog, clamp } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const machine = place(h('div', { html: `<svg width="380" height="330" viewBox="0 0 380 330">
    <rect x="20" y="60" width="340" height="230" rx="26" fill="#ffb3c9" stroke="#2b2340" stroke-width="6"/>
    <rect x="60" y="100" width="170" height="90" rx="12" fill="#1d2444"/><text x="145" y="158" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="40" fill="${C.cyan}">$$$</text>
    <circle cx="290" cy="130" r="26" fill="${C.yellow}" stroke="#2b2340" stroke-width="5"/><circle cx="290" cy="200" r="18" fill="${C.pink}" stroke="#2b2340" stroke-width="5"/>
    <rect x="80" y="232" width="220" height="22" rx="8" fill="#2b2340"/>
    <rect x="150" y="20" width="80" height="44" rx="8" fill="#c4cfe2" stroke="#2b2340" stroke-width="5"/>
    <text x="190" y="316" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="26" fill="#f2efe6">402’s MONEY PRINTER</text></svg>` }), 640, 560)
  s.add(machine, s.start + .3, { anim: 'pop' })
  // 吐出来的 USDC 小币
  const coins = Array.from({ length: 9 }, () => {
    const c = h('div', { html: `<svg width="54" height="54" viewBox="0 0 54 54"><circle cx="27" cy="27" r="24" fill="#2a64c8"/><circle cx="27" cy="27" r="19" fill="${C.usdc}"/><text x="27" y="36" text-anchor="middle" font-family="Avenir Next" font-weight="800" font-size="24" fill="#fff">$</text></svg>` })
    c.style.position = 'absolute'; c.style.left = '613px'; c.style.top = '600px'
    root.append(c)
    return c
  })
  const TN = s.word(2, 'Not so fast', -.1)
  const ban = place(h('div', {}, ic('ban', 300, C.pink, 2.4)), 640, 545)
  s.add(ban, TN + .3, { anim: 'pop' })
  s.add(pill(640, 790, 'only Circle-approved minters', '', [ic('shield', 30, '#fff', 2.4)]), s.word(2, 'minters', -.2), { anim: 'pop' })

  B.key(s.start, 1180, 900, { mood: 'happy', dur: .9 })
  B.key(s.cue(0, .3), 1180, 900, { mood: 'happy', hop: true })
  B.key(s.cue(1, -.1), 1180, 900, { mood: 'confused', shake: true })
  B.key(TN + .3, 1180, 900, { mood: 'confused', shake: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(2, -.8), 330, 930, { mood: 'explain', dur: .9 })
  return {
    update(t) {
      const vis = t >= s.start - .1 && t <= s.end + .1
      const a0 = s.cue(0, .1)
      coins.forEach((c, i) => {
        // 每 0.5 秒吐一枚，抛物线飞出；禁止章盖下后停止
        const born = a0 + i * .5, k = (t - born) / 1.4
        const on = vis && t >= born && born < TN + .3 && k < 1
        c.style.display = on ? 'block' : 'none'
        if (!on) return
        const dir = i % 2 ? 1 : -1, x = dir * (120 + i * 26) * k, y = -260 * k + 420 * k * k
        c.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(k * 400 * dir).toFixed(0)}deg)`
        c.style.opacity = (1 - clamp((k - .8) / .2)).toFixed(2)
      })
      machine.dataset.tf = t < TN + .3 ? ` rotate(${(Math.sin(t * 30) * 1.5).toFixed(2)}deg)` : ''
      s.update(t)
    },
  }
}
