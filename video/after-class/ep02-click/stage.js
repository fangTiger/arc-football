// 第 2 集《点一下就好》一镜到底：钥匙铺门口一个场景，U 老师、小 402、钓鱼佬（外卖小哥扮相）。
// 三件道具前后呼应：“同意”按钮（开权限）→ 金钥匙（权限本身，在骗子手里）→ 小 402 头顶小牌（开 / 已关闭）。
// 段落 b1–b4 只提供台词时间（剧本见 docs/video/after-class/ep02-click-script.md）
import { K, pose, show, prog, bump, shake, lerp, clamp, easeIn, easeOut, h, frag, L } from '../src/core.js'
import { LOOK2, setupLook } from '../src/look.js'
import { Actor } from '../src/cast.js'
import * as P from '../src/props.js'

const G = 930                          // 脚底高度
const UX = 260, BX = 820, PX = 1450    // U 老师、小 402、钓鱼佬的站位（世界坐标）
const PS = 300                         // 钓鱼佬尺寸（外卖小哥 SVG 宽）
const LEFT_HAND = { x: PX - PS / 2 + 62 * PS / 320, y: G - PS * 340 / 320 + 234 * PS / 320 }   // 握鱼竿的手
const KEY_AT = { x: PX + 115, y: G - 335 }                                                   // 另一只手举钥匙的位置
const TIP = { x: 990, y: 470 }                                                               // 竿梢
const DANGLE = { x: 990, y: 640 }                                                            // 鱼钩吊到小 402 鼻子前
const PAPER_REST = { x: BX + 200, y: G - 12 }                                                // 小字纸条落地处

export function build(root, { b1, b2, b3, b4, end }) {
  const world = h('div', { style: { position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px', transformOrigin: '0 0' } })
  const ui = h('div', { style: { position: 'absolute', inset: '0' } })
  root.append(world, ui)
  const look = setupLook(root, world, ui, 'keys')   // 画面风格：远景图、视差、接触阴影、轮廓光、暗角
  world.append(P.bg('keys', { plate: LOOK2 }))
  const put = (layer, node, z) => { node.classList.add('p'); node.style.zIndex = z; layer.append(node); return node }
  const actor = (who, size, z, o = {}) => { const a = new Actor(who, size, { z, ...o }); world.append(a.el); return a }

  put(world, shopfront(), 1)
  const U = actor('U', 260, 4)
  const cup = put(world, P.teacup(100), 7)
  const bot = actor('bot402', 230, 6)
  const phish = actor('courier', PS, 5, { voice: 'phish' })
  const rod = put(world, frag('<svg width="1920" height="1080" viewBox="0 0 1920 1080" style="overflow:visible"><path class="pole" stroke="#7a4a26" stroke-width="9" stroke-linecap="round" fill="none"/><path class="line" stroke="#e8e8e8" stroke-width="2.5" fill="none"/><path class="hook" stroke="#cfd6e4" stroke-width="5" fill="none" stroke-linecap="round"/></svg>'), 9)
  rod.style.left = '0'; rod.style.top = '0'
  const pole = rod.querySelector('.pole'), fline = rod.querySelector('.line'), hook = rod.querySelector('.hook')
  const btn = put(world, agreeButton(false), 10), btn2 = put(world, agreeButton(true), 10)
  const paper = put(world, finePaper(), 8)
  const key = put(world, goldKey(), 11)
  const shards = Array.from({ length: 7 }, (_, i) => put(world, shard(i), 11))
  const beard = put(world, frag('<svg width="80" height="40" viewBox="110 126 80 26"><path d="M150 136 Q130 128 112 142 Q122 150 150 144 Q178 150 188 142 Q170 128 150 136Z" fill="#5a3a22"/><rect x="138" y="130" width="24" height="9" rx="2" fill="#f3e2b0" opacity=".9"/></svg>'), 12)
  const badge = put(world, statusBadge(), 13), badgeOn = badge.querySelector('.on'), badgeOff = badge.querySelector('.off')
  const price = put(world, priceTag(), 13)
  const pay = put(world, coinLabeled('$0.002', 84), 12)      // 小 402 挣的第一笔钱
  const tip1 = put(world, coinLabeled('$0.001', 84), 12)     // U 老师请的那枚
  const tip2 = put(world, coinLabeled('$0.001', 84), 12)     // 钓鱼佬自己付的那枚
  const feeTag = put(world, P.sticker(L('$0.001 → 手续费', '$0.001 → fee'), { bg: '#3ccf6e', fs: 34, rot: -3 }), 14)
  const mag = put(world, magnifier(), 12)
  const screw = put(world, frag('<svg width="34" height="34" viewBox="-10 -10 20 20"><rect x="-2" y="-3" width="4" height="12" fill="#aab1bf"/><rect x="-6" y="-8" width="12" height="5" rx="2" fill="#cfd6e4"/></svg>'), 9)
  const err = put(world, P.errWin(L('“402”已停止工作', '"402" has stopped working')), 18)
  const smokeB = put(world, P.smoke(170), 9)
  const terms = put(ui, termsCard(), 15)
  const egg1 = put(ui, P.egg(L('这叫“授权”（approve），这张是不限额的', 'This is called an "approval." This one has no limit.')), 19)
  const egg2 = put(ui, P.egg(L('关掉（撤销授权）也是一笔交易；Arc 上手续费用 USDC 付，平时约 $0.001', 'Turning it off (revoking) is a transaction too. On Arc, fees are paid in USDC, usually about $0.001')), 19)
  const egg3 = put(ui, P.egg(L('现实里：发现点错了，越早关越好', 'In real life: if you clicked by mistake, turn it off ASAP')), 19)
  const card = put(ui, endCard(), 30)

  // ---- 关键时刻（全局秒）----
  const ENTER = b1.gc(1, -.9), CAST = b1.gc(1, .25)            // 钓鱼佬小跑进场、甩竿吊按钮
  const CLICK = b1.ge(4, .05)                                   // 小 402 按下“同意”
  const KEYFLY = CLICK + .2, BADGE = CLICK + .9                 // 钥匙飞走、头顶亮红牌
  const TURN = b2.ge(1, .15), GRAB = TURN + .25                 // 拧钥匙 → 硬币才飞走
  const CRASH = b2.ge(5, .05), CALM = b3.t0 + .5
  const WALK = b3.t0 + .2                                       // U 老师举放大镜走过来
  const SHOWC = b3.gc(5, -.15)                                  // U 老师亮出 $0.001
  const FLIP = b3.ge(5, .1), LAND = FLIP + .45, SNAG = LAND + .12
  const CAST2 = b4.gc(0, .15)
  const IDEA = b4.gc(1, -.45), SQ = b4.gc(1, -.05)
  const TOSS = b4.ge(2, .15), LAND2 = TOSS + .5
  const REV = b4.ge(3, .1)                                      // 付手续费、关掉
  const SHATTER = REV + .35
  const FLEE = b4.gc(5, .35)
  const END = end.t0

  // ---- 镜头：x、y 为画面中心对准的世界坐标，s 为放大倍数 ----
  const camKeys = [[0, { x: 760, y: 660, s: 1.32 }]]
  const move = (a, b, v) => { camKeys.push([a, { ...camKeys.at(-1)[1], e: undefined }], [b, v]) }
  move(ENTER - .2, ENTER + .8, { x: 960, y: 540, s: 1 })                 // 钓鱼佬进场：三人全景
  move(b1.gc(2, -.25), b1.gc(2, .35), { x: BX + 90, y: 680, s: 1.45 })    // 推近按钮和手指
  move(b1.gc(3, -.2), b1.gc(3, .3), { x: 640, y: 660, s: 1.22 })         // 带上 U 老师：“先看小字”
  move(b1.gc(4, -.1), b1.gc(4, .3), { x: BX + 80, y: 690, s: 1.4 })
  move(KEYFLY, KEYFLY + .8, { x: 1150, y: 600, s: 1.18 })                 // 跟着钥匙横移到钓鱼佬
  move(b2.gc(1, -.2), b2.gc(1, .5), { x: 1210, y: 640, s: 1.3 })          // 拧钥匙、硬币飞走
  move(b2.gc(3, -.25), b2.gc(3, .3), { x: 1100, y: 620, s: 1.15 })
  move(b2.gc(5, -.1), b2.gc(5, .6), { x: BX - 20, y: 680, s: 1.4 })       // 推近小 402：死机
  move(b3.t0 + .1, b3.t0 + 1, { x: 900, y: 560, s: 1.05 })               // 拉回带上 U 老师
  move(b3.gc(0, -.6), b3.gc(0, -.1), { x: 860, y: 660, s: 1.25 })         // 放大镜照纸条
  move(b3.gc(2, -.2), b3.gc(2, .3), { x: 740, y: 640, s: 1.2 })
  move(SHOWC - .4, SHOWC, { x: 960, y: 540, s: 1 })                       // 全景：硬币进来、鱼钩钩走
  move(b3.gc(7, -.4), b3.gc(7, -.22), { x: 560, y: 720, s: 2, e: easeOut })  // 甩到 U 老师的脸：“……还真是随时”
  move(b4.t0 + .05, b4.t0 + .6, { x: 1110, y: 640, s: 1.2 })              // 两人中景
  move(b4.gc(1, -.5), b4.gc(1, -.1), { x: BX + 110, y: 660, s: 1.42 })    // 小 402 有主意了
  move(b4.gc(2, -.2), b4.gc(2, .3), { x: 1110, y: 640, s: 1.2 })
  move(TOSS + .2, TOSS + .6, { x: 960, y: 540, s: 1 })                    // 全景（与硬币被钓走同构图）
  move(b4.gc(5, -.2), b4.gc(5, .2), { x: BX, y: 680, s: 1.4 })            // 推近小 402：“明年送达！”
  move(b4.gc(6, -.2), b4.gc(6, .7), { x: 960, y: 540, s: 1 })

  const U_keys = [[0, { x: UX }], [WALK, { x: UX }], [WALK + 1.1, { x: 560 }]]
  const P_keys = [[0, { x: 2250 }], [ENTER, { x: 2250, e: easeOut }], [ENTER + .9, { x: PX }], [FLEE, { x: PX, e: easeIn }], [FLEE + 1.1, { x: 2400 }]]
  const sips = [2.2, b2.gc(3, .4), b4.gc(6, -.4)]

  /** 鱼钩位置：吊着按钮 / 收回 / 去钩硬币 */
  function hookAt(t, coinPos) {
    const swing = Math.sin(t * 3.1) * 10
    const held = { x: TIP.x + 10, y: TIP.y + 70 }
    if (t < CAST) return { ...held, o: 0 }
    if (t < CLICK + .4) { const k = easeOut(prog(t, CAST, .5)); return { x: lerp(TIP.x, DANGLE.x + swing, k), y: lerp(TIP.y, DANGLE.y, k), o: 1 } }
    if (t < SNAG) return { x: lerp(DANGLE.x, held.x, easeOut(prog(t, CLICK + .4, .5))), y: lerp(DANGLE.y, held.y, easeOut(prog(t, CLICK + .4, .5))) + Math.sin(t * 3) * 6, o: 1 }
    if (t < SNAG + .7) {                         // 嗖：去钩 U 老师那枚，再收回
      const go = easeOut(prog(t, SNAG, .2)), back = easeIn(prog(t, SNAG + .25, .4))
      const out = { x: lerp(held.x, coinPos.x, go), y: lerp(held.y, coinPos.y, go) }
      return { x: lerp(out.x, KEY_AT.x - 40, back), y: lerp(out.y, KEY_AT.y + 20, back), o: 1 }
    }
    if (t < CAST2) return { x: lerp(KEY_AT.x - 40, held.x, prog(t, SNAG + .7, .5)), y: lerp(KEY_AT.y + 20, held.y, prog(t, SNAG + .7, .5)), o: 1 }
    if (t < REV + .05) { const k = easeOut(prog(t, CAST2, .5)); const up = easeIn(prog(t, b4.ge(0, .1), .4)); return { x: lerp(held.x, DANGLE.x + swing, k * (1 - up)), y: lerp(held.y, DANGLE.y, k * (1 - up)), o: 1 } }
    if (t < REV + .6) {                          // 第二次去钩，钩了个空
      const go = easeOut(prog(t, REV + .05, .18)), back = easeIn(prog(t, REV + .3, .3))
      const target = { x: BX + 70, y: G - 170 }
      return { x: lerp(lerp(held.x, target.x, go), held.x, back), y: lerp(lerp(held.y, target.y, go), held.y, back), o: 1 }
    }
    return { ...held, o: 1 }
  }

  look.ground(U, G, 1.1); look.ground(bot, G); look.ground(phish, G, 1.1)

  return t => {
    // 镜头
    const c = K(camKeys, t), s = c.s, cx = clamp(c.x, 960 / s, 1920 - 960 / s), cy = clamp(c.y, 540 / s, 1080 - 540 / s)
    world.style.transform = `scale(${s.toFixed(4)}) translate(${(960 / s - cx).toFixed(2)}px,${(540 / s - cy).toFixed(2)}px)`
    look.camera(cx, cy, s)

    // ---- 钓鱼佬 ----
    const px = K(P_keys, t).x, dxp = px - PX
    const running = (t > ENTER && t < ENTER + .9) || t > FLEE
    const php = running ? Math.abs(Math.sin(t * 13)) * 22 : 0
    const bow = bump(t, b3.gc(6, -.05), .7)
    phish.update(t, { x: px, y: G - php, r: -bow * 12 + shake(t, SHATTER, 4, .6, 40) }, t > SHATTER + .05 ? 'bare' : 'idle')
    // 鱼竿：从握竿的手伸到竿梢；鱼线从竿梢到鱼钩
    const hx = LEFT_HAND.x + dxp, hy = LEFT_HAND.y - php
    const tipNow = { x: TIP.x + dxp + Math.sin(t * 2) * 4, y: TIP.y - php + bump(t, CAST, .4) * -40 + bump(t, CAST2, .4) * -40 }
    const rodO = t > ENTER ? 1 : 0
    pole.setAttribute('d', `M${hx.toFixed(1)} ${hy.toFixed(1)} L${tipNow.x.toFixed(1)} ${tipNow.y.toFixed(1)}`)
    const hk = hookAt(t, { x: BX + 70, y: G - 170 })
    const hkx = hk.x + (t > FLEE ? dxp : 0), hky = hk.y
    fline.setAttribute('d', `M${tipNow.x.toFixed(1)} ${tipNow.y.toFixed(1)} Q${((tipNow.x + hkx) / 2).toFixed(1)} ${(Math.max(tipNow.y, hky) + 30).toFixed(1)} ${hkx.toFixed(1)} ${hky.toFixed(1)}`)
    hook.setAttribute('d', `M${hkx.toFixed(1)} ${hky.toFixed(1)} v14 a8 8 0 1 1 -12 -4`)
    rod.style.opacity = rodO; rod.style.visibility = rodO ? 'visible' : 'hidden'
    // 按钮挂在鱼钩下：第一次按下后收回、消失；第二次带“转发”图标
    const press = bump(t, CLICK - .1, .25)
    pose(btn, { x: hkx, y: hky + 46, s: 1 - press * .12, r: Math.sin(t * 3.1) * 4, o: (t > CAST && t < CLICK + .7) ? 1 - prog(t, CLICK + .45, .25) : 0 }, 'c')
    pose(btn2, { x: hkx, y: hky + 46, r: Math.sin(t * 3.1) * 4, o: t > CAST2 && t < REV ? prog(t, CAST2, .2) * (1 - prog(t, b4.ge(0, .1), .3)) : 0 }, 'c')
    // 小字纸条：先挂在按钮下，按下后飘落到地上；U 老师用放大镜照它
    const fall = prog(t, CLICK + .1, 1.1)
    const pBase = t < CLICK + .1 ? { x: hkx, y: hky + 110, r: Math.sin(t * 3.1) * 5 } : { x: lerp(DANGLE.x, PAPER_REST.x, fall) + Math.sin(fall * 9) * 30 * (1 - fall), y: lerp(DANGLE.y + 110, PAPER_REST.y, easeIn(fall)), r: Math.sin(fall * 7) * 25 * (1 - fall) + fall * 8 }
    pose(paper, { ...pBase, s: t > CLICK + 1.2 ? .8 : 1, o: t > CAST + .2 ? 1 - prog(t, b4.t0, .4) : 0 }, 'c')

    // ---- 钥匙：按下后从按钮里蹦出来，飞到钓鱼佬手里；拧一下；最后碎掉 ----
    const kf = prog(t, KEYFLY, .7)
    const turn = prog(t, TURN - .1, .2)
    const keyHold = { x: KEY_AT.x + dxp, y: KEY_AT.y - php + Math.sin(t * 2.5) * 4 }
    const keyPos = t < KEYFLY + .7 ? { x: lerp(DANGLE.x, KEY_AT.x, easeOut(kf)), y: lerp(DANGLE.y, KEY_AT.y, kf) - Math.sin(kf * Math.PI) * 180 } : keyHold
    pose(key, { ...keyPos, r: t < KEYFLY + .7 ? kf * 360 : -30 + turn * 90 - bump(t, b2.gc(4), .5) * 15, s: 1 + bump(t, KEYFLY + .7, .3) * .2, o: t > KEYFLY && t < SHATTER ? 1 : 0 }, 'c')
    shards.forEach((sh, i) => {
      const k = prog(t, SHATTER, .7), a = i / shards.length * Math.PI * 2
      const rest = { x: keyHold.x - 20 + (i - 3) * 9, y: keyHold.y + 40 + (i % 2) * 8 }
      const fly = { x: keyHold.x + Math.cos(a) * 90 * easeOut(k), y: keyHold.y + Math.sin(a) * 60 * easeOut(k) - Math.sin(k * Math.PI) * 30 }
      const p = t < SHATTER + .7 ? fly : { x: lerp(fly.x, rest.x, prog(t, SHATTER + .7, .3)), y: lerp(fly.y, rest.y, prog(t, SHATTER + .7, .3)) }
      pose(sh, { ...p, r: k * 400 + i * 50, o: t > SHATTER && t < FLEE + .1 ? 1 : 0 }, 'c')
    })
    // 假胡子掉下来，留在地上
    const bf = prog(t, SHATTER + .05, .6)
    pose(beard, { x: PX + 2 + bf * 10, y: lerp(G - PS * 340 / 320 + 157 * PS / 320, G - 12, easeIn(bf)), r: bf * 160, o: t > SHATTER + .05 ? 1 : 0 }, 'c')

    // ---- U 老师 ----
    const ux = K(U_keys, t).x
    const uMood = t > b4.ge(6, .1) ? 'happy' : (t > SNAG && t < SNAG + .5) ? 'surprised' : 'idle'
    const uTalk = [b1, b3, b4].some(S => S.lines.some(l => l.who === 'U' && t > l.start - .2 && t < l.end + .2))
    U.update(t, { x: ux, y: G - bump(t, SNAG, .35) * 20 }, uTalk && uMood === 'idle' && !(t > b3.gc(7, -.3) && t < b3.ge(7, .3)) ? 'explain' : uMood)
    const deadpan = t > b3.gc(7, -.45) && t < b3.ge(7, .35) ? 1 : 0
    const sip = Math.max(deadpan * prog(t, b3.gc(7, -.45), .2), ...sips.map(a => bump(t, a, .6)))
    pose(cup, { x: ux - 150, y: G - 125 - sip * 55, r: -sip * 35, o: t > WALK && t < b3.ge(1, .3) ? 0 : 1 }, 'c')
    // 放大镜：U 老师走过来，照地上的纸条
    const mk = prog(t, WALK + .3, 1.2)
    pose(mag, { x: lerp(ux + 110, PAPER_REST.x - 10, easeOut(mk)) + Math.sin(t * 4) * 6, y: lerp(G - 180, PAPER_REST.y - 40, easeOut(mk)), r: -20, o: t > WALK && t < b3.ge(1, .3) ? 1 - prog(t, b3.ge(1, 0), .3) : 0 }, 'c')

    // ---- 小 402 ----
    const bx = BX
    let hop = bump(t, .5, .4) * 50 + bump(t, b1.gc(0, .9), .4) * 40
    hop += bump(t, b1.gc(2, -.05), .4) * 60 + bump(t, CLICK - .25, .3) * 30 + bump(t, b2.gc(3, -.05), .35) * 40
    hop += bump(t, LAND - .05, .35) * 40 + bump(t, LAND2 - .05, .35) * 50 + bump(t, REV - .2, .45) * 90 + bump(t, b4.gc(5, -.05), .35) * 40
    let r = Math.sin(t * 9) * 8 * (t < b1.gc(1, -.3) ? 1 : 0)                      // 开头捧着钱转圈
    r += shake(t, GRAB + .3, 6, .5, 40) + (t > b3.gc(4, -.1) && t < b3.ge(4, .1) ? Math.sin(t * 30) * 6 : 0)
    let mood = 'happy'
    if (t > b2.t0) mood = 'confused'
    if (t > b2.gc(3, -.1) && t < b2.ge(3, .2)) mood = 'happy'
    if (t > CRASH && t < CALM) mood = 'crash'
    if (t > LAND && t < SNAG + .2) mood = 'happy'
    if (t > b4.t0 + .3) mood = 'idle'
    if (t > LAND2) mood = 'happy'
    if (t > b4.ge(6, .1)) mood = 'happy'
    let face = ''
    if (t > b1.gc(2, -.1) && t < b1.ge(2, .3)) face = P.face.stars()           // 免费？一年？！
    if (t > IDEA && t < SQ) face = P.face.emoji('💡')
    if (t > SQ && t < b4.ge(1, .3)) face = P.face.squint402()
    if (t > b4.gc(5, -.1) && t < b4.ge(5, .3)) face = P.face.red402()
    bot.overlay('face', 'botFace', face)
    bot.update(t, { x: bx, y: G - hop, r }, mood)
    show(err, t, CRASH + .15, CALM, { base: { x: bx + 60, y: 430 } })
    pose(smokeB, { x: bx + 40, y: G - 330 - ((t * 40) % 40), o: prog(t, CRASH, .3) * (1 - prog(t, CALM - .3, .4)) * .9 }, 'c')
    // 头顶小牌：按下后亮红“开”，关掉后翻成绿“已关闭”
    const flip = prog(t, REV + .15, .25)
    const pulse = bump(t, b3.gc(1, 1.0), .5) * .25 + bump(t, REV + .15, .4) * .3
    pose(badge, { x: bx, y: G - 430 - hop * .6, s: (1 + pulse) * lerp(.5, 1, Math.min(1, prog(t, BADGE, .3) * 1.4)), sy: Math.abs(Math.cos(flip * Math.PI)) || .02, o: t > BADGE ? prog(t, BADGE, .2) * (1 - prog(t, END, .3)) : 0 }, 'c')
    badgeOn.style.display = flip < .5 ? 'flex' : 'none'; badgeOff.style.display = flip < .5 ? 'none' : 'flex'
    show(price, t, b4.gc(1, .5), REV + .1, { base: { x: bx + 250, y: G - 430 } })
    // 螺丝：翻遍全身，倒出一颗
    const sk = prog(t, b3.ge(4, -.75), .35)
    pose(screw, { x: bx + 40 + sk * 30, y: lerp(G - 120, G - 14, easeIn(sk)), r: sk * 300, o: t > b3.ge(4, -.75) && t < b4.t0 ? 1 : 0 }, 'c')

    // ---- 硬币 ----
    // ① 第一笔钱：一直举着，拧钥匙后飞到钓鱼佬手里，他眯眼看完揣兜
    const held = { x: bx - 135, y: G - 255 - hop + Math.sin(t * 6) * 5 }
    const gk = prog(t, GRAB, .55)
    const phHand = { x: PX + 150 + dxp, y: G - 245 }
    const payPos = t < GRAB ? held : { x: lerp(held.x, phHand.x, easeOut(gk)), y: lerp(held.y, phHand.y, gk) - Math.sin(gk * Math.PI) * 200 }
    pose(pay, { ...payPos, r: Math.sin(t * 9) * 8, s: t > GRAB + .55 ? 1 + bump(t, b2.gc(2, -.1), .5) * .2 : 1, o: 1 - prog(t, b2.gc(4, .3), .3) }, 'c')
    // ② U 老师亮出 $0.001，弹给小 402；落手“叮”，随即被鱼钩钩走
    const fl = prog(t, FLIP, .45)
    const uShow = { x: ux + 130, y: G - 250 + Math.sin(t * 5) * 4 }
    const inHand = { x: bx + 70, y: G - 170 }
    let t1 = t < FLIP ? uShow : t < SNAG + .2 ? { x: lerp(uShow.x, inHand.x, fl), y: lerp(uShow.y, inHand.y, fl) - Math.sin(fl * Math.PI) * 90 } : hookAt(t, inHand)
    pose(tip1, { ...t1, s: t < FLIP ? 1.25 : 1.1, r: Math.sin(t * 8) * 6, o: t > SHOWC && t < SNAG + .7 ? prog(t, SHOWC, .2) * (1 - prog(t, SNAG + .5, .2)) : 0 }, 'c')
    // ③ 钓鱼佬抛来 $0.001：一落手，小 402 拍头顶小牌，硬币化成手续费
    const tk = prog(t, TOSS, .5)
    const from = { x: PX + 150, y: G - 245 }
    let t2 = t < LAND2 ? { x: lerp(from.x, inHand.x, tk), y: lerp(from.y, inHand.y, tk) - Math.sin(tk * Math.PI) * 70 } : inHand
    if (t > REV) { const u2 = easeIn(prog(t, REV, .2)); t2 = { x: lerp(inHand.x, bx, u2), y: lerp(inHand.y, G - 430 - hop * .6, u2) } }
    pose(tip2, { ...t2, s: 1.1 * (1 - prog(t, REV + .15, .1)), r: Math.sin(t * 8) * 6, o: t > TOSS ? 1 : 0 }, 'c')
    show(feeTag, t, REV + .2, b4.gc(5, -.2), { base: { x: bx - 230, y: G - 300 } })

    // ---- 屏幕层 ----
    show(terms, t, b3.gc(0, -.05), b3.ge(1, .3), { base: { x: 960, y: 210 } })
    show(egg1, t, b3.gc(0, .3), b3.ge(1, .3), { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    show(egg2, t, b3.gc(3, -.1), b3.ge(5), { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    show(egg3, t, REV + .6, END - .2, { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    look.update()   // 接触阴影：在所有角色更新之后
    card.style.opacity = prog(t, END - .1, .6).toFixed(3)
    card.style.visibility = t > END - .1 ? 'visible' : 'hidden'
  }
}

/** 钥匙铺门面：橱窗里挂一排钥匙，门头挂一把大钥匙招牌 */
function shopfront() {
  let keys = ''
  for (let i = 0; i < 7; i++) keys += `<g transform="translate(${470 + i * 46} 520) rotate(${(i % 2 ? 8 : -6)})"><path d="M0 0 V18" stroke="#9aa1b8" stroke-width="2"/><circle cy="30" r="10" fill="none" stroke="#ffd23f" stroke-width="5"/><path d="M0 40 V74 M0 60 h9 M0 70 h7" stroke="#ffd23f" stroke-width="5"/></g>`
  return frag(`<svg width="1920" height="1080" viewBox="0 0 1920 1080" style="left:0;top:0"><rect x="380" y="430" width="560" height="310" rx="10" fill="#232a48" stroke="#3a4266" stroke-width="6"/>
  <rect x="440" y="480" width="360" height="200" rx="8" fill="#2f3a63" opacity=".9"/><path d="M440 498 H800" stroke="#9aa1b8" stroke-width="3"/>${keys}
  <rect x="820" y="470" width="100" height="270" rx="6" fill="#1a2038"/><circle cx="902" cy="610" r="7" fill="#ffd23f"/>
  <g transform="translate(660 395)" style="filter:drop-shadow(0 0 12px #ffd23f)"><circle cx="-70" r="26" fill="none" stroke="#ffd23f" stroke-width="10"/><path d="M-44 0 H70 M40 0 v22 M62 0 v16" stroke="#ffd23f" stroke-width="10" stroke-linecap="round"/></g></svg>`)
}

/** “同意”按钮，下面挂一张灰色小字纸条（纸条是单独道具）；share 为第二次的“转发”版 */
function agreeButton(share) {
  return h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 30px', background: '#3ccf6e', borderRadius: '40px', boxShadow: '0 6px 0 #239a4c, 0 10px 22px rgba(0,0,0,.4)', color: '#fff', font: '900 44px var(--cn)', whiteSpace: 'nowrap' } },
    L('同意', 'Agree'), share ? h('span', { style: { font: '800 26px var(--num)', background: 'rgba(255,255,255,.25)', borderRadius: '20px', padding: '4px 12px' } }, L('↗ 转发 ×3', '↗ Tag ×3')) : null)
}
function finePaper() {
  return frag(`<svg width="130" height="90" viewBox="0 0 130 90"><rect x="2" y="2" width="126" height="86" rx="6" fill="#e9e6dc"/>${[16, 28, 40, 52, 64, 76].map(y => `<rect x="12" y="${y}" width="${y === 76 ? 60 : 106}" height="4" rx="2" fill="#a9a59a"/>`).join('')}</svg>`)
}
/** 金钥匙：柄上写“免密 / AUTO-PAY” */
function goldKey() {
  return frag(`<svg width="190" height="90" viewBox="0 0 190 90" style="filter:drop-shadow(0 0 10px rgba(255,210,63,.8))"><circle cx="45" cy="45" r="40" fill="#ffd23f"/><circle cx="45" cy="45" r="30" fill="#e0a800"/>
  <text x="45" y="${L(53, 50)}" text-anchor="middle" font-family="PingFang SC, Avenir Next, sans-serif" font-weight="900" font-size="${L(22, 13)}" fill="#fff">${L('免密', 'AUTO-PAY')}</text>
  <rect x="82" y="36" width="104" height="18" rx="6" fill="#ffd23f"/><rect x="150" y="50" width="12" height="22" fill="#ffd23f"/><rect x="170" y="50" width="12" height="16" fill="#ffd23f"/></svg>`)
}
function shard(i) {
  const pts = ['0,0 22,6 10,20', '0,0 18,-4 14,16', '0,4 16,0 20,18 4,14', '0,0 14,8 2,16', '0,0 20,2 8,14', '0,0 12,-6 16,10', '0,0 18,10 6,18'][i]
  return frag(`<svg width="26" height="26" viewBox="-4 -8 28 30"><polygon points="${pts}" fill="#ffd23f" stroke="#e0a800" stroke-width="2"/></svg>`)
}
/** 头顶小牌：红“免密支付：开” / 绿“免密支付：已关闭” */
function statusBadge() {
  const box = (cls, bg, text) => h('div.' + cls, { style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 24px', background: bg, color: '#fff', borderRadius: '16px', font: '900 36px var(--cn)', whiteSpace: 'nowrap', boxShadow: '0 6px 16px rgba(0,0,0,.4)', border: '4px solid rgba(255,255,255,.8)' } }, text)
  return h('div', {}, box('on', '#ff3b4f', L('免密支付：开', 'Auto-pay: ON')), box('off', '#3ccf6e', L('免密支付：已关闭', 'Auto-pay: OFF')))
}
/** 小价签：$0.001（导演要求：清楚可读、停留够久） */
function priceTag() {
  return h('div', { style: { background: '#ffd23f', color: '#2b2340', font: '900 50px var(--num)', padding: '8px 22px', borderRadius: '12px', boxShadow: '0 6px 16px rgba(0,0,0,.4)', transform: 'rotate(4deg)', whiteSpace: 'nowrap' } }, '$0.001')
}
/** 硬币加金额 */
function coinLabeled(text, size) {
  return h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' } }, P.coin(size),
    h('div', { style: { font: '900 38px var(--num)', color: '#ffd23f', textShadow: '0 2px 6px #000, 0 0 3px #000' } }, text))
}
function magnifier() {
  return frag('<svg width="170" height="170" viewBox="0 0 170 170"><circle cx="66" cy="66" r="50" fill="rgba(191,233,255,.25)" stroke="#2b2340" stroke-width="12"/><circle cx="66" cy="66" r="50" fill="none" stroke="#c9a24a" stroke-width="6"/><path d="M104 104 L156 156" stroke="#7a4a26" stroke-width="20" stroke-linecap="round"/><path d="M40 44 q14 -16 32 -12" stroke="#fff" stroke-width="6" fill="none" opacity=".7" stroke-linecap="round"/></svg>')
}
/** 小字放大版：贴在屏幕上 */
function termsCard() {
  return h('div', { style: { width: '1360px', padding: '26px 44px', background: '#f4f1e6', borderRadius: '18px', boxShadow: '0 14px 34px rgba(0,0,0,.45)', border: '5px solid #c9a24a', textAlign: 'center' } },
    h('div', { style: { font: '800 28px var(--cn)', color: '#8a8270', marginBottom: '8px' } }, L('🔍 小字（放大）', '🔍 THE FINE PRINT (zoomed in)')),
    h('div', { style: { font: '900 50px var(--cn)', color: '#2b2340' } }, L('对方可随时拿你的钱，不限金额。', 'He may take your money. Anytime. Any amount.')))
}

/** 片尾：署名、非官方声明、音乐与声音致谢 */
function endCard() {
  return h('div', { style: { position: 'absolute', inset: '0', background: 'radial-gradient(900px 600px at 50% 30%, #2a2050, #0d0b1a)', display: 'flex', alignItems: 'center', justifyContent: 'center' } },
    h('div', { style: { width: '1500px', textAlign: 'center', color: '#fff' } },
      h('div', { style: { font: '900 92px var(--cn)', letterSpacing: '4px' } }, L('下课以后', 'After Class')),
      h('div', { style: { font: '700 40px var(--num)', color: '#ffd23f', margin: '6px 0 34px' } }, L('After Class · 第 2 集《点一下就好》', 'Ep. 2 "Just One Click"')),
      h('div', { style: { font: '600 34px/1.7 var(--cn)', color: 'rgba(255,255,255,.85)' } },
        h('div', {}, L('作者个人原创 · 非官方 · 与 Circle 无关联', 'Original work by the author · Unofficial · Not affiliated with Circle')),
        h('div', {}, 'Author: Captain@mycndota'),
        h('div', { style: { fontSize: '28px', color: 'rgba(255,255,255,.6)' } }, 'Music: "Lobby Time" by Kevin MacLeod (incompetech.com) · CC BY 4.0'),
        h('div', { style: { fontSize: '28px', color: 'rgba(255,255,255,.6)' } }, L('配音：AI 复刻音色，声音样本来自 AISHELL-3（Apache-2.0）', 'Voices: AI voice cloning from AISHELL-3 samples (Apache-2.0)')),
        h('div', { style: { fontSize: '26px', color: 'rgba(255,255,255,.45)', marginTop: '18px' } }, L('故事发生在作者网站上的“不夜城”，城里的灯跟着 Arc 链上的真实交易亮', "Set in Night City, the author's website, where the lights follow real transactions on the Arc chain")))))
}
