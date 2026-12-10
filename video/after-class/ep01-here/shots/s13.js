// 镜号 13 派活：一扇门亮着“402 先给钱”，一个小机器人自己投币，门开了；身后的人刚掏出钱包，愣住，耸耸肩揣回去
import { pose, prog, bump, lerp, easeInOut } from '../../src/core.js'
import { actor, prop, egg, P, GROUND } from './kit.js'

export function build(S) {
  S.add(P.bg('door'))
  const door = prop(S, P.door402(), 2)
  const scr = door.querySelector('.door-scr'), leaf = door.querySelector('.door-leaf')
  const bot = actor(S, 'bot402', 170, { z: 5 }); bot.el.style.filter = 'hue-rotate(150deg) saturate(.8)'
  const c = prop(S, P.coin(56), 6)
  const man = prop(S, P.person(), 4)
  const arm = man.querySelector('.arm')
  const eg = egg(S, 'x402', .4)
  return (lt, t) => {
    pose(door, { x: 960, y: 930, o: 1 }, 'bc')
    const open = prog(lt, 1.6, .4)
    leaf.style.background = open > 0 ? '#ffe9a8' : '#0b0e1d'
    scr.style.borderColor = 'transparent'
    door.querySelector('.d4').textContent = open > 0 ? '200' : '402'
    door.querySelector('.d4').style.color = open > 0 ? '#3ccf6e' : '#ff3b4f'
    door.querySelector('.d5').style.opacity = open > 0 ? 0 : 1
    // 小机器人走到门口 → 投币 → 走进门里
    const walk = easeInOut(prog(lt, 0, 1.0)), enter = prog(lt, 2.1, .7)
    bot.update(t, { x: lerp(300, 830, walk) + enter * 130, y: GROUND - bump(lt, 1.1, .3) * 30, s: 1 - enter * .3, o: 1 - prog(lt, 2.6, .3) }, open > 0 ? 'happy' : 'idle')
    const ck = prog(lt, 1.1, .45)
    pose(c, { x: lerp(880, 960, ck), y: lerp(760, 560, ck) - Math.sin(ck * Math.PI) * 120, o: ck > 0 && ck < 1 ? 1 : 0, r: ck * 360 }, 'c')
    // 路人：掏钱包 → 愣住 → 耸肩 → 揣回去
    const up = prog(lt, .9, .3) * (1 - prog(lt, 3.1, .4))
    arm.setAttribute('transform', `rotate(${-up * 70} 155 150)`)
    pose(man, { x: 1500, y: GROUND + 12 - bump(lt, 2.6, .4) * 26, o: 1 }, 'bc')
    eg(lt)
  }
}
