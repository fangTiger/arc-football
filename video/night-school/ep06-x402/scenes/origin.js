// 402 的来历：状态码 200 OK / 404 Not Found / 402 Payment Required（落灰的旧牌子被擦亮）→ x402 开放标准，最早由 Coinbase 推出 → 售货机比喻
import { h, Scene, place, prog } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('origin', root)
  sectionTitle(s, 'Where 402 comes from', s.start + .2)
  const O = s.cue(5, -.3)
  const code = (n, txt, col) => h('div', { style: { display: 'flex', alignItems: 'center', gap: '26px', margin: '16px 0' } },
    h('span', { style: { minWidth: '120px', textAlign: 'center', padding: '6px 18px', borderRadius: '12px', background: col, color: '#fff', font: 'italic 700 46px var(--num)' } }, n),
    h('span', { style: { font: 'italic 700 42px var(--num)', color: '#1d1a26' } }, txt))
  const c200 = code('200', 'OK', C.ok), c404 = code('404', 'Not Found', C.grey), c402 = code('402', 'Payment Required', C.pink)
  const win = card(960, 470, 1000, 420, [h('div', {},
    h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', padding: '14px 22px', background: '#ece8df', borderRadius: '26px 26px 0 0' } },
      ...['#ff6b6b', '#ffd23f', '#3fbf7f'].map(c => h('span', { style: { width: '16px', height: '16px', borderRadius: '50%', background: c } })),
      h('span', { style: { marginLeft: '16px', padding: '4px 18px', borderRadius: '999px', background: '#fff', font: '600 22px Menlo, monospace', color: '#6b6577' } }, 'https://…  status code')),
    h('div', { style: { padding: '20px 48px' } }, c200, c404, c402))])
  s.add(win, s.cue(0, -.1), { out: O, anim: 'pop' })
  s.fx(c200, s.word(1, '200', -.1), { anim: 'left' })
  s.fx(c404, s.word(1, '404', -.1), { anim: 'left' })
  const T402 = s.cue(2, -.1)
  s.fx(c402, T402, { anim: 'left' })
  s.add(pill(1300, 700, 'reserved for decades', 'ghost', [ic('clock', 28, '#4a4558', 2.4)]), s.word(3, 'decades', -.2), { out: O, anim: 'pop' })
  s.add(pill(960, 800, 'x402 · an open standard · first launched by Coinbase', 'dark', [ic('bolt', 30, C.cyan, 2.4)]), s.word(4, 'open', -.2), { out: O, anim: 'pop' })
  // 售货机比喻
  const vm = place(h('div', { html: `<svg width="300" height="420" viewBox="0 0 300 420"><rect x="10" y="10" width="280" height="400" rx="24" fill="#2a3266" stroke="${C.pink}" stroke-width="6"/>
    <rect x="34" y="40" width="160" height="250" rx="10" fill="#1d2444"/>${[0, 1, 2, 3].map(r => [0, 1, 2].map(c => `<rect x="${46 + c * 50}" y="${54 + r * 58}" width="36" height="40" rx="6" fill="${['#ffd23f', '#3ef2e0', '#ff4fa3', '#4f95f5'][(r + c) % 4]}"/>`).join('')).join('')}
    <rect x="212" y="60" width="56" height="30" rx="6" fill="#ffd23f"/><text x="240" y="82" text-anchor="middle" font-family="Avenir Next Condensed" font-weight="700" font-size="20" fill="#2b2340">402</text>
    <rect x="226" y="120" width="28" height="60" rx="6" fill="#1d2444"/><rect x="40" y="320" width="220" height="60" rx="10" fill="#1d2444"/></svg>` }), 960, 520)
  const TV = s.word(5, 'vending', -.3)
  s.add(vm, TV, { anim: 'pop' })
  s.add(pill(560, 520, 'coin in', 'cyan', [ic('coin', 30, '#0f2b2a', 2.4)]), s.word(5, 'Coin', -.2), { anim: 'pop' })
  s.add(pill(1360, 520, 'snack out', '', [ic('check', 30, '#fff', 3)]), s.word(5, 'snack', -.2), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(T402, 1730, 930, { mood: 'confused', shake: true })
  B.key(s.word(3, 'Payment'), 1730, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      // 402 牌子：先灰扑扑，说到 Payment Required 时擦亮发光
      if (t >= s.start - .1 && t <= s.end + .1) {
        const k = prog(t, s.word(3, 'Payment', -.2), .8)
        c402.style.filter = `grayscale(${(1 - k).toFixed(2)}) drop-shadow(0 0 ${(k * 16).toFixed(0)}px ${C.pink})`
      }
      s.update(t)
    },
  }
}
