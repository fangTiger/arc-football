// 用不到就撤销：授权不会因为你忘了就失效 → 额度改回 0 就是撤销 → 有些钱包和工具能列出授权 → 402：钥匙还我！
import { h, Scene, place, prog } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { keySVG, tagEl } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('revoke', root)
  sectionTitle(s, 'Revoke what you don’t use', s.start + .2)
  const k = place(keySVG(300, C.fire, true), 760, 440)
  s.add(k, s.cue(0, -.1), { anim: 'pop' })
  const tag = tagEl('limit: ∞', '#ffd6cc'); const tagP = place(tag, 760, 560)
  s.add(tagP, s.cue(0, .1), { anim: 'pop' })
  s.add(pill(760, 660, 'doesn’t expire on its own', 'ghost', [ic('clock', 28, '#4a4558', 2.4)]), s.word(0, 'expire', -.3), { anim: 'pop' })
  const bin = place(h('div', { style: { width: '170px', height: '200px', borderRadius: '10px 10px 24px 24px', background: '#3a4680', border: `5px solid ${C.cyan}`, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: '18px', boxSizing: 'border-box', font: 'italic 700 28px var(--num)', color: C.cyan } }, 'revoked'), 1300, 500)
  s.add(bin, s.word(1, 'zero', -.4), { anim: 'pop' })
  const TZ = s.word(1, 'zero', -.1)
  s.add(pill(1300, 700, 'set it back to 0 = revoke', 'cyan', [ic('undo', 30, '#0f2b2a', 2.4)]), s.word(1, 'revoking', -.3), { anim: 'pop' })
  s.add(pill(1000, 820, 'some wallets and tools list your approvals', 'dark', [ic('list', 30, C.cyan, 2.4)]), s.word(2, 'list', -.3), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(3, -.1), 1760, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) {
        const z = prog(t, TZ, .9)
        tag.textContent = z > .5 ? 'limit: 0' : 'limit: ∞'
        k.dataset.tf = ` translate(${(z * 540).toFixed(1)}px, ${(z * 60).toFixed(1)}px) scale(${(1 - z * .6).toFixed(2)})`
        k.style.opacity = String(1 - z * .7)
      }
      s.update(t)
    },
  }
}
