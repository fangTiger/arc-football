// 一句话 + 比喻：USDC 由 Circle 发行、现金和现金等价物支持、设计上可赎回 1 美元 → 兑换柜台：交 1 美元换券，券交回来烧掉、拿回 1 美元
import { h, Scene, place, prog, easeInOut, lerp } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('intro', root)
  sectionTitle(s, 'What is USDC?', s.start + .2)
  const o1 = s.cue(3, -.3)
  const row = (icon, text, color) => h('div.row', { style: { font: 'italic 700 40px var(--num)', margin: '12px 0' } }, ic(icon, 42, color, 2.4), text)
  const r1 = row('coin', 'issued by Circle', C.usdc), r2 = row('shield', 'backed by cash & cash equivalents', C.cash), r3 = row('bill', 'designed: 1 USDC → $1', C.pink)
  const c = card(960, 470, 1080, 360, [h('div', { style: { display: 'flex', alignItems: 'center', height: '100%', padding: '0 56px', gap: '50px' } },
    h('div.chalk', { style: { fontSize: '104px', color: '#2160c4' } }, 'USDC'), h('div', {}, r1, r2, r3))], { tab: C.usdc })
  s.add(c, s.cue(0, -.1), { out: o1, anim: 'pop' })
  s.fx(r1, s.word(0, 'Circle', -.2), { anim: 'left' })
  s.fx(r2, s.word(1, 'cash', -.2), { anim: 'left' })
  s.fx(r3, s.word(2, 'redeemable', -.2), { anim: 'left' })
  s.add(pill(960, 740, 'e.g. short-term U.S. Treasuries', 'ghost'), s.word(1, 'Treasuries', -.3), { out: o1, anim: 'pop' })

  // 比喻：兑换柜台
  const booth = card(960, 470, 520, 380, [h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: '30px', gap: '14px' } },
    h('div.chalk', { style: { fontSize: '50px', color: '#1d1a26' } }, 'Ticket counter'),
    h('div', { style: { width: '300px', height: '160px', borderRadius: '16px', background: '#1d2444', border: '6px solid #c4cfe2' } }))], { tab: C.yellow })
  s.add(booth, s.cue(3, -.1), { anim: 'pop' })
  const bill = place(h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '18px 26px', borderRadius: '12px', background: C.cash, color: '#fff', font: 'italic 700 40px var(--num)' } }, ic('bill', 46, '#fff', 2.2), '$1'), 960, 520)
  const ticket = place(h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '18px 26px', borderRadius: '12px', background: C.usdc, color: '#fff', font: 'italic 700 40px var(--num)', border: '4px dashed #fff' } }, ic('tag', 42, '#fff', 2.4), '1 USDC'), 960, 520)
  const flame = place(h('div', {}, ic('flame', 120, C.fire, 2.4)), 1430, 470)
  const T3a = s.word(3, 'dollar', -.3), T3b = s.word(3, 'voucher', -.3), T4a = s.word(4, 'back', -.3), T4b = s.word(4, 'burned', -.3), T4c = s.word(4, 'your dollar', -.4)
  s.add(bill, T3a, { anim: 'fade' })
  s.add(ticket, T3b, { anim: 'fade' })
  s.add(flame, T4b, { out: T4c + .6, anim: 'pop' })
  s.add(pill(560, 760, 'hand over $1 → get a voucher', 'cyan'), T3b + .2, { out: T4a, anim: 'pop' })
  s.add(pill(1360, 760, 'voucher back → burned → $1 back', '', [ic('flame', 30, '#fff', 2.4)]), T4b, { anim: 'pop' })

  U.key(s.cue(0, -.4), 200, 930, { mood: 'explain' })
  B.key(s.cue(0, -.4), 1730, 930, { mood: 'idle' })
  B.key(T3b + .3, 1730, 930, { mood: 'happy', hop: true })
  B.key(T4b, 1730, 930, { mood: 'confused', shake: true })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) {
        // 钞票：从左边递进窗口，最后退回左边；券：从窗口递到右边，交回窗口后飞进火焰烧掉
        const bIn = easeInOut(prog(t, T3a, .9)), bOut = easeInOut(prog(t, T4c, .9))
        bill.dataset.tf = ` translateX(${lerp(lerp(-560, 0, bIn), -560, bOut).toFixed(1)}px)`
        const tOut = easeInOut(prog(t, T3b, .9)), tBack = easeInOut(prog(t, T4a, .7)), tBurn = easeInOut(prog(t, T4b, .6))
        ticket.dataset.tf = ` translateX(${(lerp(lerp(0, 470, tOut), 0, tBack) + tBurn * 470).toFixed(1)}px) scale(${lerp(1, .2, tBurn).toFixed(2)})`
      }
      s.update(t)
      // 引擎刷新后再按动画状态覆盖：券烧完就不见
      if (prog(t, T4b, .6) >= 1) ticket.style.visibility = 'hidden'
    },
  }
}
