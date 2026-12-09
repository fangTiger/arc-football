// 城里实拍（本分支本地构建，主网实时数据）：体育场点开一次传球的“整笔交易”→ 灯塔光束扫向巨鲸落点，三档颜色
import { h, Scene, place, prog, easeInOut, lerp } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'

export function build(root, { U, B }) {
  const s = new Scene('city', root)
  sectionTitle(s, 'Live in Night City', s.cue(0, -.2))
  const TA = s.cue(0, -.1), TB = s.cue(3, -.25), TZ = s.word(2, 'Tap', -.2)
  const frame = (src, at, zoom, origin) => {
    const v = h('video', { src, muted: '', playsinline: '', preload: 'auto', style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: `scale(${zoom})`, transformOrigin: origin } })
    v.dataset.at = at
    const inner = h('div', { style: { width: '100%', height: '100%', overflow: 'hidden', borderRadius: '18px' } }, v)
    return { v, el: place(h('div.card', { style: { width: '1136px', height: '640px', padding: '12px', background: '#fbfaf6' } }, inner), 960, 530) }
  }
  const A = frame('assets/ep02-transaction/stadium.mp4', TA, 1, '0% 40%')
  const L = frame('assets/ep02-transaction/lighthouse.mp4', TB, 1.15, '60% 45%')
  s.add(A.el, TA, { out: TB + .1, anim: 'fade' })
  s.add(L.el, TB, { anim: 'fade' })
  s.add(pill(560, 240, 'LIVE · Night City', '', [h('span', { style: { width: '14px', height: '14px', borderRadius: '50%', background: '#fff', boxShadow: '0 0 10px #fff', display: 'inline-block' } })]), s.word(0, 'right now', -.2), { anim: 'pop' })
  s.add(pill(1300, 850, 'Stadium · 体育场', 'dark', [ic('coin', 30, C.usdc, 2.2)]), s.word(1, 'Stadium', -.2), { out: TB, anim: 'pop' })
  s.add(pill(700, 850, 'the whole label, step by step', 'cyan', [ic('tag', 30, '#0f2b2a', 2.4)]), s.word(2, 'label', -.3), { out: TB, anim: 'pop' })
  const tier = (x, col, text, w) => s.add(pill(x, 850, text, 'dark', [h('span', { style: { width: '22px', height: '22px', borderRadius: '50%', background: col, boxShadow: `0 0 14px ${col}`, display: 'inline-block' } })]), s.word(4, w, -.2), { anim: 'pop' })
  // 灯塔名牌在三档出现前退场，避免叠在一起
  const o3 = s.word(4, 'Blue', -.5)
  s.add(pill(1300, 850, 'Lighthouse · 灯塔', 'dark', [ic('eye', 30, C.cyan, 2.2)]), TB + .2, { out: o3, anim: 'pop' })
  tier(560, '#4f95f5', '≥ 100K', 'Blue'); tier(900, '#ffffff', '≥ 1M', 'white'); tier(1240, '#f5c542', '≥ 10M', 'gold')

  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1750, 930, { mood: 'idle' })
  B.key(s.word(2, 'label'), 1750, 930, { mood: 'happy', hop: true })
  B.key(s.word(4, 'gold'), 1750, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      // 先算本帧的附加位移，再交给场景刷新（否则单帧截图时位移不生效）
      if (t < s.start - .1 || t > s.end + .1) return s.update(t)
      // 说到“点开一次传球”时推近到详情卡
      const k = easeInOut(prog(t, TZ, 1.2))
      A.v.style.transform = `scale(${lerp(1, 1.75, k).toFixed(3)})`
      s.update(t)
    },
  }
}
