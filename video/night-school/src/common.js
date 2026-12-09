// 全系列共用的固定场景：开头“上节课答案”、结尾“下课 + 小测验”、城里实拍画框
import { h, Scene, place, prog } from './core.js'
import { card, pill, ic, C, sectionTitle, endCredits } from './ui.js'

/** 开头 3 秒：上节课测验卡，正确选项亮起打勾。cfg: {q, options:[3], right:0..2, pill, pillIcon} */
export function answerScene(root, { U, B }, cfg) {
  const s = new Scene('answer', root)
  sectionTitle(s, 'Answer from last class', s.start + .1)
  const opt = (k, text) => {
    const r = k === cfg.right
    return h('div.row', { style: { font: 'italic 700 40px var(--num)', margin: '10px 0', opacity: r ? 1 : .4 } },
      h('span', { style: { width: '56px', height: '56px', borderRadius: '50%', background: r ? C.ok : C.grey, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } }, 'ABC'[k]), text,
      r ? ic('check', 46, C.ok, 3.4) : null)
  }
  const rows = cfg.options.map((o, k) => opt(k, o))
  const q = card(960, 500, 1160, 360, [h('div', { style: { padding: '36px 56px' } },
    h('div.chalk', { style: { fontSize: cfg.q.length > 44 ? '38px' : '46px', color: '#1d1a26', marginBottom: '14px' } }, cfg.q), ...rows)], { tab: C.pink })
  s.add(q, s.start + .15, { anim: 'pop' })
  const letter = 'ABC'[cfg.right]
  s.fx(rows[cfg.right], s.word(0, letter + '.', -.1), { anim: 'pop' })
  if (cfg.pill) s.add(pill(960, 770, cfg.pill, 'cyan', [ic(cfg.pillIcon || 'check', 30, '#0f2b2a', 2.6)]), s.word(0, cfg.pillWord || letter + '.', .3), { anim: 'pop' })
  U.key(0, 200, 930, { mood: 'explain', dur: 0 })
  B.key(0, 1730, 930, { mood: 'idle', dur: 0 })
  B.key(s.word(0, letter + '.'), 1730, 930, { mood: 'happy', hop: true })
  return { update: t => s.update(t) }
}

/**
 * 下课：三张回顾卡 → 下课铃 → 测验卡 → 小 402 的气泡 → “答案下节课” → 片尾署名。
 * 句子顺序固定：0 回顾，1 下课铃，2 题目，3 选项，4 小 402，5 收尾（含 Answer）。
 * cfg: {recap:[[icon, text, color, word]×3], q, options:[[text, word]×3]}
 */
export function quizScene(root, { U, B }, cfg) {
  const s = new Scene('quiz', root)
  sectionTitle(s, 'Class dismissed', s.cue(0, -.2))
  const o1 = s.cue(1, -.3)
  cfg.recap.forEach(([icon, text, col, w], k) => {
    const c = card(560 + k * 400, 500, 360, 220, [h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '16px', padding: '0 16px', textAlign: 'center' } }, ic(icon, 70, col === C.yellow ? '#c99a12' : col, 2.2), h('div', { style: { font: 'italic 700 34px/1.1 var(--num)' } }, text))], { tab: col })
    s.add(c, s.word(0, w, -.15), { out: o1, anim: 'up' })
  })
  const TB = s.word(1, 'bell', -.25)
  const bell = place(h('div', {}, ic('bell', 170, C.yellow, 1.8)), 960, 480)
  s.add(bell, TB, { out: s.cue(2, -.3), anim: 'pop' })
  const opt = (k, [text, w]) => {
    const el = h('div.row', { style: { font: 'italic 700 44px var(--num)', margin: '14px 0' } },
      h('span', { style: { width: '62px', height: '62px', borderRadius: '50%', background: C.pink, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } }, 'ABC'[k]), text)
    s.fx(el, s.word(3, w, -.15), { anim: 'left' })
    return el
  }
  const q = card(900, 500, 1000, 470, [h('div', { style: { padding: '44px 64px' } },
    h('div.chalk', { style: { fontSize: cfg.q.length > 40 ? '46px' : '54px', color: '#1d1a26', marginBottom: '20px' } }, cfg.q),
    ...cfg.options.map((o, k) => opt(k, o)))], { tab: C.pink })
  s.add(q, s.cue(2, -.2), { anim: 'pop' })
  s.add(pill(960, 820, 'Answer: next class', 'cyan', [ic('bell', 30, '#0f2b2a', 2.4)]), s.word(5, 'Answer', -.2), { anim: 'pop' })
  endCredits(s, s.cueEnd(5, .2))

  U.key(s.start, 200, 930, { mood: 'explain' })
  U.key(TB, 200, 930, { mood: 'happy', hop: true })
  U.key(s.cue(2, -.2), 200, 930, { mood: 'explain' })
  U.key(s.cueEnd(5, .1), 200, 930, { mood: 'happy', hop: true })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(TB, 1730, 930, { mood: 'idle', hop: true })
  B.key(s.cue(4, -.3), 1730, 930, { mood: 'happy', hop: true })
  B.key(s.cue(5, .1), 1730, 930, { mood: 'confused', dur: .6 })
  B.key(s.cueEnd(5, .1), 1730, 930, { mood: 'happy', hop: true })
  return {
    update(t) {
      if (t >= s.start - .1 && t <= s.end + .1) { const k = prog(t, TB, 1.4); bell.dataset.tf = ` rotate(${Math.sin(k * 26) * 22 * (1 - k)}deg)` }
      s.update(t)
    },
  }
}

/** 城里实拍画框：录屏放进白色圆角框，zoom/origin 把主体放大到画框中央；返回 {v, el} */
export function cityFrame(src, at, zoom = 1, origin = '50% 50%') {
  const v = h('video', { src, muted: '', playsinline: '', preload: 'auto', style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: `scale(${zoom})`, transformOrigin: origin } })
  v.dataset.at = at
  const inner = h('div', { style: { width: '100%', height: '100%', overflow: 'hidden', borderRadius: '18px' } }, v)
  return { v, el: place(h('div.card', { style: { width: '1136px', height: '640px', padding: '12px', background: '#fbfaf6' } }, inner), 960, 530) }
}
/** “LIVE · Night City” 小胶囊 */
export function livePill(x = 560, y = 240) {
  return pill(x, y, 'LIVE · Night City', '', [h('span', { style: { width: '14px', height: '14px', borderRadius: '50%', background: '#fff', boxShadow: '0 0 10px #fff', display: 'inline-block' } })])
}
