// 镜号 24 片尾：署名、非官方声明、音乐与声音致谢；角落“本集点名次数：0”；最后 3 秒“这条巷子真的开着 → 不夜城 · 售货机巷”
import { pose, show, prog, h, L } from '../../src/core.js'
import { actor, prop, P } from './kit.js'

export function build(S) {
  S.add(P.bg('end'))
  const box = prop(S, h('div', { style: { width: '1500px', textAlign: 'center', color: '#fff' } },
    h('div', { style: { font: '900 92px var(--cn)', letterSpacing: '4px' } }, L('下课以后', 'After Class')),
    h('div', { style: { font: '700 40px var(--num)', color: '#ffd23f', margin: '6px 0 34px' } }, L('After Class · 第 1 集《到！》', 'Ep. 1 "Here!"')),
    h('div', { style: { font: '600 34px/1.7 var(--cn)', color: 'rgba(255,255,255,.85)' } },
      h('div', {}, L('作者个人原创 · 非官方 · 与 Circle 无关联', 'Original work by the author · Unofficial · Not affiliated with Circle')),
      h('div', {}, 'Author: Captain@mycndota'),
      h('div', { style: { fontSize: '28px', color: 'rgba(255,255,255,.6)' } }, 'Music: "Lobby Time" by Kevin MacLeod (incompetech.com) · CC BY 4.0'),
      h('div', { style: { fontSize: '28px', color: 'rgba(255,255,255,.6)' } }, L('配音：AI 复刻音色，声音样本来自 AISHELL-3（Apache-2.0）', 'Voices: AI voice cloning from AISHELL-3 samples (Apache-2.0)')),
      h('div', { style: { fontSize: '26px', color: 'rgba(255,255,255,.45)', marginTop: '18px' } }, L('故事发生在作者网站上的“不夜城”，城里的灯跟着 Arc 链上的真实交易亮', "Set in Night City, the author's website, where the lights follow real transactions on the Arc chain")))), 5)
  const zero = prop(S, h('div', { style: { font: '800 34px var(--cn)', color: '#ff8cc6', background: 'rgba(255,79,163,.12)', border: '3px solid #ff4fa3', borderRadius: '14px', padding: '10px 22px', transform: 'rotate(-3deg)' } }, L('本集点名次数：0', 'Times anyone was actually called: 0')), 6)
  // 最后 3 秒：售货机巷
  const venue = prop(S, h('div', { style: { position: 'absolute', inset: 0 } }, P.bg('alley')), 7)
  const vend = new (actor(S, 'vendo', 330).constructor)('vendo', 330); venue.append(vend.el)
  vend.overlay('face', 'vendFace', P.face.flat())
  vend.overlay('glass', 'vendGlass', P.pizza(100).outerHTML, 'background:rgba(191,233,255,.16);border-radius:12%')
  const go = prop(S, h('div', { style: { font: '900 64px var(--cn)', color: '#fff', background: 'rgba(20,15,36,.85)', border: '5px solid #3ef2e0', borderRadius: '20px', padding: '20px 40px', whiteSpace: 'nowrap' } }, L('这条巷子真的开着 → 不夜城 · 售货机巷', 'This alley is real → Night City · Vending Alley')), 8)
  const V = S.dur - 3
  S.root.querySelectorAll('.actor').forEach(a => { if (!venue.contains(a)) a.remove() })
  return (lt, t) => {
    show(box, lt, .1, V, { anim: 'up', base: { x: 960, y: 470 } })
    show(zero, lt, 1.2, V, { base: { x: 1560, y: 900 } })
    venue.style.opacity = prog(lt, V, .4)
    vend.update(t, { x: 960, y: 930 })
    show(go, lt, V + .3, Infinity, { base: { x: 960, y: 300 } })
  }
}
