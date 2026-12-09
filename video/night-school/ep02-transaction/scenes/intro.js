// 一句话 + 比喻：Arc 上的交易是公开的（可选隐私在路线图上、未上线）→ 交易是明信片不是密封信 → 背面印着快递单
import { h, Scene, place, prog } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('intro', root)
  sectionTitle(s, 'Public by default', s.start + .2)
  const o1 = s.cue(2, -.3)
  const pub = card(860, 430, 880, 250, [h('div', { style: { display: 'flex', alignItems: 'center', height: '100%', padding: '0 56px', gap: '40px' } },
    ic('eye', 130, C.usdc, 1.8), h('div', {}, h('div.chalk', { style: { fontSize: '84px', color: '#2160c4' } }, 'PUBLIC'), h('div.big', { style: { fontSize: '40px', color: '#1d1a26' } }, 'anyone can read a transaction')))], { tab: C.usdc })
  s.add(pub, s.word(0, 'public', -.2), { out: o1, anim: 'pop' })
  const priv = card(860, 700, 880, 150, [h('div', { style: { display: 'flex', alignItems: 'center', height: '100%', padding: '0 48px', gap: '28px' } },
    ic('lock', 64, C.grey, 2.2), h('div', {}, h('div.lab', {}, 'ON THE ROADMAP · NOT LIVE YET'), h('div.big', { style: { fontSize: '38px', color: '#6b6577', marginTop: '2px' } }, 'opt-in privacy')))], { style: { opacity: .9, border: '3px dashed #b9b3c4' } })
  s.add(priv, s.word(1, 'roadmap', -.25), { out: o1, anim: 'up' })

  // 比喻：密封的信（×）vs 明信片（✓）
  const TP = s.word(2, 'postcard', -.2), TS = s.word(2, 'sealed', -.2), TB = s.word(3, 'back', -.3)
  const letter = place(h('div', { html: `<svg width="360" height="232" viewBox="0 0 420 270"><rect x="4" y="4" width="412" height="262" rx="16" fill="#f6efe0" stroke="#d9cdb4" stroke-width="4"/><path d="M8 10 L210 150 L412 10" fill="none" stroke="#d9cdb4" stroke-width="5"/><circle cx="210" cy="150" r="26" fill="#d04545"/></svg>` }), 1320, 470)
  const pcFront = h('div', { html: `<svg width="560" height="360" viewBox="0 0 420 270"><rect x="4" y="4" width="412" height="262" rx="16" fill="#1d2444" stroke="#3ad6ff" stroke-width="4"/>
    ${[[40, 150, 40, 90], [90, 120, 46, 120], [146, 170, 36, 70], [192, 100, 54, 140], [256, 140, 40, 100], [306, 116, 70, 124]].map(([x, y, w, hh]) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="#2a3266"/>`).join('')}
    ${Array.from({ length: 26 }, (_, k) => `<rect x="${48 + (k * 53) % 320}" y="${128 + (k * 37) % 110}" width="8" height="10" fill="${['#ffd23f', '#3ef2e0', '#ff4fa3'][k % 3]}"/>`).join('')}
    <text x="210" y="64" text-anchor="middle" font-family="Chalkboard SE" font-weight="700" font-size="27" fill="#f2efe6">Greetings from Night City</text></svg>` })
  const pcBack = h('div', { html: `<svg width="560" height="360" viewBox="0 0 420 270"><rect x="4" y="4" width="412" height="262" rx="16" fill="#fbfaf6" stroke="#d9cdb4" stroke-width="4"/>
    <rect x="22" y="22" width="376" height="226" rx="10" fill="none" stroke="${C.yellow}" stroke-width="5" stroke-dasharray="12 8"/>
    ${['FROM', 'TO', 'TX HASH', 'BLOCK', 'FEE', 'CONTENTS'].map((k, i) => `<text x="44" y="${62 + i * 34}" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="22" fill="#6b6577">${k}</text><rect x="160" y="${48 + i * 34}" width="${[150, 150, 190, 170, 110, 220][i]}" height="16" rx="8" fill="#e3dfd5"/>`).join('')}</svg>` })
  pcBack.style.display = 'none'
  const pc = place(h('div', { style: { filter: 'drop-shadow(0 18px 30px rgba(0,0,0,.35))' } }, pcFront, pcBack), 760, 500)
  s.add(pc, TP, { anim: 'pop' })
  s.add(pill(760, 760, 'a postcard', 'cyan', [ic('check', 30, '#0f2b2a', 3)]), TP + .2, { out: TB, anim: 'pop' })
  s.add(letter, TS, { out: TB, anim: 'pop' })
  const cross = place(h('div', {}, ic('cross', 150, C.pink, 3)), 1320, 470)
  s.add(cross, TS + .35, { out: TB, anim: 'pop' })
  s.add(pill(1320, 690, 'not a sealed letter', 'ghost'), TS + .3, { out: TB, anim: 'pop' })
  s.add(pill(760, 760, 'the shipping label is on the back', '', [ic('tag', 30, '#fff', 2.4)]), TB + .5, { anim: 'pop' })

  U.key(s.cue(0, -.4), 200, 930, { mood: 'explain' })
  B.key(s.cue(0, -.4), 1730, 930, { mood: 'confused' })
  B.key(TP, 1730, 930, { mood: 'idle', hop: true })
  return {
    update(t) {
      // 先算本帧的附加位移，再交给场景刷新（否则单帧截图时位移不生效）
      if (t < s.start - .1 || t > s.end + .1) return s.update(t)
      const k = prog(t, TB, .8)
      pcFront.style.display = k < .5 ? 'block' : 'none'
      pcBack.style.display = k < .5 ? 'none' : 'block'
      // 翻面时向画面中央挪一点
      pc.dataset.tf = ` translateX(${(k * 200).toFixed(1)}px) scaleX(${Math.abs(Math.cos(k * Math.PI)).toFixed(3)})`
      s.update(t)
    },
  }
}
