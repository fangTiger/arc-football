// 城里实拍（本分支本地构建，主网实时数据）：金库，存入胶囊滑进金库门、转出坐运钞车去跨链桥、批次从侧门开出
import { Scene } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { cityFrame, livePill } from '../../src/common.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const A = cityFrame('assets/ep05-gateway/vault.mp4', s.cue(0, -.1), 1.12, '42% 55%')
  s.add(A.el, s.cue(0, -.1), { anim: 'fade' })
  s.add(livePill(), s.word(0, 'Night City', -.2), { anim: 'pop' })
  const tag = (i, text, icon, col, w, last) => s.add(pill(1300, 850, text, 'dark', [ic(icon, 30, col, 2.2)]), s.word(i, w, -.2), { out: last ? null : s.cue(i + 1, -.1), anim: 'pop' })
  tag(0, 'Vault · 金库', 'shield', C.yellow, 'Vault')
  tag(1, 'deposits → vault door', 'arrowIn', C.usdc, 'Deposits')
  tag(2, 'transfers out → armored vans', 'arrowOut', C.pink, 'armored')
  tag(3, 'batches → side gate', 'list', C.cyan, 'batch', true)

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  B.key(s.word(2, 'vans'), 1750, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}
