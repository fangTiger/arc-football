// 小 402 的傻问题：把 5 USDC 装进贴爱心的“绝密”信封 → 老师：谁都看得到，信封翻成明信片
import { h, Scene, place, prog } from '../../src/core.js'
import { pill, ic, C } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('hook', root)
  const front = h('div', { html: `<svg width="420" height="270" viewBox="0 0 420 270"><rect x="4" y="4" width="412" height="262" rx="16" fill="#f6efe0" stroke="#d9cdb4" stroke-width="4"/>
    <path d="M8 10 L210 150 L412 10" fill="none" stroke="#d9cdb4" stroke-width="5"/>
    <path d="M210 128 c-14 -18 -44 -8 -34 14 c6 12 34 30 34 30 s28 -18 34 -30 c10 -22 -20 -32 -34 -14z" fill="${C.pink}"/>
    <g transform="rotate(-12 110 215)"><rect x="40" y="190" width="150" height="46" rx="6" fill="none" stroke="#d04545" stroke-width="4"/>
    <text x="115" y="222" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="26" fill="#d04545">TOP SECRET</text></g></svg>` })
  const back = h('div', { html: `<svg width="420" height="270" viewBox="0 0 420 270"><rect x="4" y="4" width="412" height="262" rx="16" fill="#fbfaf6" stroke="#d9cdb4" stroke-width="4"/>
    <rect x="322" y="22" width="74" height="86" rx="6" fill="${C.usdc}"/><text x="359" y="76" text-anchor="middle" font-family="Avenir Next" font-weight="800" font-size="34" fill="#fff">$</text>
    <line x1="210" y1="30" x2="210" y2="240" stroke="#e3dfd5" stroke-width="3"/>
    <text x="36" y="110" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="46" fill="#1d1a26">5 USDC</text>
    <text x="36" y="160" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="28" fill="#6b6577">for my friend ♥</text>
    <text x="232" y="160" font-family="Menlo" font-size="20" fill="#1d1a26">TO 0xF00D…CAFE</text>
    <text x="232" y="196" font-family="Menlo" font-size="20" fill="#1d1a26">FROM 0x4020…0402</text></svg>` })
  back.style.display = 'none'
  const env = place(h('div', { style: { filter: 'drop-shadow(0 18px 30px rgba(0,0,0,.35))' } }, front, back), 760, 470)
  const T0 = s.start + .3, TF = s.word(2, 'Everyone', -.2)
  s.add(env, T0, { anim: 'pop' })
  // 翻面后四周冒出“眼睛”：谁都看得到
  const eyes = [[480, 300], [1060, 280], [430, 620], [1110, 640], [760, 200]].map(([x, y], k) => {
    const e = place(h('div', {}, ic('eye', 74, C.cyan, 2.2)), x, y)
    s.add(e, TF + .35 + k * .12, { anim: 'pop' })
    return e
  })
  s.add(pill(760, 760, 'public · anyone can read it', '', [ic('eye', 30, '#fff', 2.4)]), s.word(2, 'see', -.1), { anim: 'pop' })

  B.key(s.start, 1180, 900, { mood: 'happy', dur: .9 })
  B.key(s.cue(0, .4), 1180, 900, { mood: 'happy', hop: true })
  B.key(s.cue(1, -.1), 1180, 900, { mood: 'confused', shake: true })
  B.key(TF + .4, 1180, 900, { mood: 'confused', shake: true })
  U.key(s.start, 200, 930, { mood: 'idle' })
  U.key(s.cue(2, -.8), 330, 930, { mood: 'explain', dur: .9 })
  return {
    update(t) {
      // 先算本帧的附加位移，再交给场景刷新（否则单帧截图时位移不生效）
      if (t < s.start - .1 || t > s.end + .1) return s.update(t)
      const k = prog(t, TF, .7)
      front.style.display = k < .5 ? 'block' : 'none'
      back.style.display = k < .5 ? 'none' : 'block'
      env.dataset.tf = ` scaleX(${Math.abs(Math.cos(k * Math.PI)).toFixed(3)}) rotate(${(Math.sin(t * 2) * 2).toFixed(2)}deg)`
      eyes.forEach((e, i) => { e.dataset.tf = ` translateY(${(Math.sin(t * 3 + i) * 6).toFixed(1)}px)` })
      s.update(t)
    },
  }
}
