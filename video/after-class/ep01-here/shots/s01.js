// 镜号 1 钩子：胸牌大特写，小 402 对胸牌哈气、擦亮、臭美；名牌埋伏笔“它自己还不知道”
import { K, pose, show, prog, bump, frag, L } from '../../src/core.js'
import { actor, prop, nameCard, P } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const bot = actor(S, 'bot402', 700)
  // 胸牌区：x 863–1057，y 806–887（脚底 1000）
  const fog = prop(S, frag('<div style="width:230px;height:120px;border-radius:60px;background:radial-gradient(#fff 0,#fff0 70%)"></div>'), 6)
  const hand = prop(S, frag('<svg width="110" height="90" viewBox="0 0 110 90"><ellipse cx="55" cy="45" rx="48" ry="36" fill="#eef2fa"/><ellipse cx="55" cy="45" rx="48" ry="36" fill="none" stroke="#c4cfe2" stroke-width="5"/></svg>'), 7)
  const huh = prop(S, frag(`<div style="font:900 70px var(--cn);color:#cfeeff;white-space:nowrap">${L('哈——', 'Hhhaaa—')}</div>`), 8)
  const sparkle = prop(S, frag('<svg width="160" height="160" viewBox="-50 -50 100 100"><path d="M0 -46 Q4 -4 46 0 Q4 4 0 46 Q-4 4 -46 0 Q-4 -4 0 -46Z" fill="#fff"/></svg>'), 8)
  const card = nameCard(S, 'bot402', .5, Infinity, 70, 70)
  return (lt, t) => {
    const lean = K([[0, { x: 960, y: 1000, r: 0, s: 1 }], [.5, { r: -5, y: 1010 }], [1.9, { r: -4 }], [2.2, { r: 4, y: 990 }], [2.6, { r: -4 }], [3.0, { r: 3 }]], lt)
    bot.update(t, lean, lt > 1.9 ? 'happy' : 'idle')
    show(huh, lt, .15, .9, { anim: 'up', base: { x: 1160, y: 700 } })
    // 雾气：哈气时出现，擦的时候一点点没了
    pose(fog, { x: 960, y: 846, o: Math.min(prog(lt, .25, .3), 1 - prog(lt, 1.0, .8)) * .8 }, 'c')
    const wipe = lt > .95 && lt < 1.9
    pose(hand, { x: 960 + Math.sin((lt - .95) * 16) * 80, y: 846, o: wipe ? 1 : 0 }, 'c')
    pose(sparkle, { x: 1050, y: 815, s: bump(lt, 1.95, .55) * 1.1, r: lt * 90, o: bump(lt, 1.95, .55) }, 'c')
    card(lt)
  }
}
