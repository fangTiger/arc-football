// 镜号 6：U 老师端茶进来，一脸“又来了”；“它不是在点你名。402 就是机器在说：先给钱。”
import { K, show, pose, prog, bump } from '../../src/core.js'
import { actor, prop, nameCard, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('alley'))
  const bot = actor(S, 'bot402', 230)
  const U = actor(S, 'U', 330)
  const cup = prop(S, P.teacup(110), 7)
  const book = prop(S, P.notebook(110), 2)
  const card = nameCard(S, 'U', .7, Infinity, 70, 70)
  return (lt, t) => {
    // 小 402 还在喘气
    bot.update(t, { x: 560, y: GROUND, sy: 1 + Math.sin(lt * 14) * .03 * (1 - prog(lt, 1.5, 2)) }, lt < 1.4 ? 'idle' : 'confused')
    const u = K([[0, { x: 2150, y: GROUND }], [1.2, { x: 1250 }]], lt)
    const mood = lt > S.cue(1, -.1) ? 'explain' : 'idle'
    U.update(t, u, mood)
    // 茶杯在 U 老师左手边，1.0 秒喝一口
    const sip = bump(lt, .95, .55)
    pose(cup, { x: u.x - 190, y: u.y - 150 - sip * 60, r: -sip * 35, o: 1 }, 'c')
    pose(book, { x: u.x + 150, y: u.y - 120, r: 12, o: 1 }, 'c')
    card(lt)
  }
}
