// 怎么运作：三步。① 源链销毁 → ② Circle 核对并签一张回执（证明 attestation）→ ③ 回执送到目标链，铸造新 USDC
import { h, Scene, place, svgLayer, prog, easeInOut, lerp } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('steps', root)
  sectionTitle(s, 'Three steps', s.start + .2)
  const step = (x, n, icon, col, title, sub) => card(x, 470, 420, 360, [h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '30px 26px', gap: '14px', textAlign: 'center' } },
    h('div', { style: { width: '62px', height: '62px', borderRadius: '50%', background: col, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', font: 'italic 700 38px var(--num)' } }, n),
    ic(icon, 90, col, 2.2), h('div', { style: { font: 'italic 700 40px/1.1 var(--num)', color: '#1d1a26' } }, title), h('div.lab', {}, sub))], { tab: col })
  const s1 = step(460, '1', 'flame', C.fire, 'Burn', 'ON THE CHAIN IT’S LEAVING')
  const s2 = step(880, '2', 'stamp', C.arcCyan, 'Signed receipt', 'CIRCLE · “ATTESTATION”')
  const s3 = step(1300, '3', 'coin', C.usdc, 'Mint', 'ON THE OTHER CHAIN')
  s.add(s1, s.word(1, 'One', -.2), { anim: 'up' })
  s.add(s2, s.word(2, 'Two', -.2), { anim: 'up' })
  s.add(s3, s.word(3, 'Three', -.2), { anim: 'up' })
  const path = svgLayer(1920, 1080, `<path d="M460 700 Q670 800 880 700 Q1090 800 1300 700" fill="none" stroke="#f2efe6" stroke-width="4" stroke-dasharray="10 12" opacity=".6"/>`)
  s.add(path, s.word(2, 'receipt', -.2), { anim: 'fade' })
  const receipt = place(h('div', { style: { padding: '10px 18px', borderRadius: '10px', background: '#fbfaf6', border: `4px solid ${C.arcCyan}`, font: 'italic 700 26px var(--num)', color: '#1d1a26', display: 'flex', gap: '8px', alignItems: 'center' } }, ic('stamp', 28, C.arcCyan, 2.4), 'signed'), 880, 700)
  const TR = s.word(2, 'signs', -.1), TM = s.word(3, 'goes', -.2)
  s.add(receipt, TR, { anim: 'pop' })
  s.add(pill(880, 850, 'burned here, minted there', 'cyan'), s.cue(4, -.1), { anim: 'pop' })

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1790, 930, { mood: 'idle' })
  B.key(s.cue(4, -.1), 1790, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) {
        const k = easeInOut(prog(t, TM, 1.2))
        receipt.dataset.tf = ` translate(${lerp(0, 420, k).toFixed(1)}px, ${(Math.sin(k * Math.PI) * 60).toFixed(1)}px)`
      }
      s.update(t)
    },
  }
}
