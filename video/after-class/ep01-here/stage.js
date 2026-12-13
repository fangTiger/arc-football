// 第 1 集《到！》v5 一镜到底（结尾：贩卖机要打分，小 402 用 402 收打分费，把多花的钱要回来）：全片只有售货机巷一个场景，U 老师、小 402、贩卖机从头到尾都在场上；
// 镜头只推近、拉远，不硬切；道具跟着台词出现。段落 b1–b4 只提供台词时间（剧本见 docs/video/after-class/ep01-here-script.md）
import { K, pose, show, prog, bump, shake, lerp, clamp, easeIn, easeOut, h, frag, L } from '../src/core.js'
import { LOOK2, setupLook } from '../src/look.js'
import { Actor } from '../src/cast.js'
import * as P from '../src/props.js'

const G = 930                         // 脚底高度
const UX = 250, BX = 660, VX = 1440   // U 老师、小 402、贩卖机的站位（世界坐标）
const SLOT = { x: VX - 30, y: 852 }   // 贩卖机取物口（量自 470 宽的贩卖机：高 539，取物口在 81.8%–89.4%）

export function build(root, { b1, b2, b3, b4, end }) {
  // world 跟着镜头缩放平移；ui 是贴在屏幕上的（计数器、小票、彩蛋小字、片尾）
  const world = h('div', { style: { position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px', transformOrigin: '0 0' } })
  const ui = h('div', { style: { position: 'absolute', inset: '0' } })
  root.append(world, ui)
  const look = setupLook(root, world, ui, 'alley')   // 画面风格：远景图、视差、接触阴影、轮廓光、暗角
  world.append(P.bg('alley', { plate: LOOK2 }))
  const put = (layer, node, z) => { node.classList.add('p'); node.style.zIndex = z; layer.append(node); return node }
  const actor = (who, size, z) => { const a = new Actor(who, size, { z }); world.append(a.el); return a }

  const vend = actor('vendo', 470, 3)
  vend.overlay('glass', 'vendGlass', P.pizza(130).outerHTML, 'background:rgba(191,233,255,.16);border-radius:12%')
  const board = put(world, P.priceBoard(), 4)
  const U = actor('U', 260, 4)
  const cup = put(world, P.teacup(100), 7), book = put(world, P.notebook(100), 2)
  const rays = put(world, P.rays(760), 2)
  const bot = actor('bot402', 230, 6)
  const err = put(world, P.errWin(L('“402”已停止工作', '"402" has stopped working')), 18)
  const smokeB = put(world, P.smoke(170), 9), smokeV = put(world, P.smoke(220), 9)
  const tag = put(world, P.sticker(L('402 = 先付钱', '402 = PAY FIRST'), { bg: '#ff3b4f', fs: 54, rot: 4 }), 16)
  const coins = [0, 1, 2].map(() => put(world, P.coin(56), 8))
  const change = put(world, h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' } }, P.coin(84),
    h('div', { style: { font: '900 36px var(--num)', color: '#ffd23f', textShadow: '0 2px 6px #000' } }, '$0.002')), 10)
  const arrow = put(world, frag('<svg width="220" height="60" viewBox="0 0 220 60"><path d="M0 30 H186" stroke="#fff" stroke-width="12" stroke-linecap="round"/><path d="M166 6 L216 30 L166 54Z" fill="#fff"/></svg>'), 8)
  const egg = put(ui, P.egg(L('0.006：机器付款的真实中位数，2026-11 实测', '$0.006: real median robot payment, Nov 2026')), 19)
  const cnt = put(ui, P.counter(L('买了几口', 'Bites bought')), 12), num = cnt.querySelector('.cn-n')
  const rc = put(ui, P.receipt([
    [L('小票', 'RECEIPT'), 'dim'], [L('每口 $0.006', 'Per bite $0.006')], [L('× 167 口', '× 167 bites')], ['────────'],
    [L('共付 $1.002', 'TOTAL $1.002'), 'big'], [L('买整块只要 $1.00', 'Whole slice: $1.00'), 'dim']]), 14)
  const card = put(ui, endCard(), 30)

  // ---- 关键时刻（全局秒）----
  const SLAP = b1.ge(2, -.15)                                  // 拍“每口”按钮
  const HOPS = [b1.gc(4), b1.gc(7), b1.gc(9)]                   // 三次喊到
  const X3 = b1.gc(9)
  const CRASH = b2.ge(3, .05), CALM = b2.gc(4, .5)              // 报错冒烟 → 烟停
  const STAR = b2.gc(6)
  const BUY = [b3.ge(0, .1), b3.ge(2, .05)]                    // 前两口
  const M0 = b3.ge(2, .2), M1 = M0 + 3.4                        // 快进：2 → 167 口
  const PRINT = b3.ge(2, 3.7)
  const SQ = b4.gc(2, -.4)                                      // 小 402 眯眼：“402！打分要先付钱”
  const SPIT = b4.gm(4, .75), FRY = SPIT + .3                   // 贩卖机付打分费、冒烟
  const STARS = b4.gc(5)                                        // 五星好评
  const END = end.t0
  const vend402 = [[b1, 3], [b1, 6], [b1, 8], [b3, 1]].map(([s, i]) => [s.gc(i, -.05), s.ge(i, .45)])

  // ---- 镜头：x、y 为画面中心对准的世界坐标，s 为放大倍数 ----
  const camKeys = [[0, { x: 960, y: 540, s: 1 }]]
  const move = (a, b, v) => { camKeys.push([a, { ...camKeys.at(-1)[1], e: undefined }], [b, v]) }
  move(b1.gc(1, -.2), b1.gc(1, .9), { x: 1080, y: 700, s: 1.22 })        // 推近价签和贩卖机
  move(b2.gc(0, -.2), b2.gc(0, .8), { x: 960, y: 540, s: 1 })            // 拉回，带上 U 老师
  move(b2.gc(3, -.2), b2.gc(3, .5), { x: 680, y: 640, s: 1.3 })         // 推近小 402（报错）
  move(b2.gc(4, 0), b2.gc(4, .9), { x: 720, y: 700, s: 1.12 })
  move(b3.gc(0, -.3), b3.gc(0, .6), { x: 1040, y: 700, s: 1.14 })        // 买买买：中景
  move(M0, M0 + .8, { x: 960, y: 540, s: 1 })
  move(b4.t0 + .1, b4.gc(0, .4), { x: VX - 120, y: 660, s: 1.3 })       // 贩卖机：“请为本次购物打分”
  move(b4.gc(1, -.35), b4.gc(1, .2), { x: 820, y: 700, s: 1.3 })        // 小 402 眼睛一亮
  move(b4.gc(2, -.3), b4.gc(2, .3), { x: 760, y: 700, s: 1.4 })
  move(b4.gc(3, -.55), b4.gc(3, -.3), { x: VX, y: 540, s: 2, e: easeOut })  // 甩到贩卖机的脸：“……到？”
  move(b4.gc(4, .3), b4.gc(4, 1.3), { x: 1040, y: 700, s: 1.12 })
  move(b4.gc(6, -.2), b4.gc(6, .7), { x: 960, y: 540, s: 1 })

  const U_keys = [[0, { x: UX }], [b2.gc(2, 0), { x: UX }], [b2.gc(2, 1.4), { x: 330 }], [b3.gc(0, -.2), { x: 330 }], [b3.gc(0, .8), { x: 280 }]]
  const B_keys = [[0, { x: -170, e: easeOut }], [1.25, { x: BX }], [b3.gc(0, .1), { x: BX }], [b3.gc(0, .9), { x: 720 }]]
  const sips = [2.6, b1.gc(6), b2.gc(1), b4.gc(6, -.4)]

  look.ground(vend, G, 1.4); look.ground(U, G, 1.1); look.ground(bot, G)

  return t => {
    // 镜头
    const c = K(camKeys, t), s = c.s, cx = clamp(c.x, 960 / s, 1920 - 960 / s), cy = clamp(c.y, 540 / s, 1080 - 540 / s)
    world.style.transform = `scale(${s.toFixed(4)}) translate(${(960 / s - cx).toFixed(2)}px,${(540 / s - cy).toFixed(2)}px)`
    look.camera(cx, cy, s)

    // ---- 贩卖机 ----
    const n = count(t)
    const montage = t > M0 && t < M1
    const say402 = vend402.some(([a, b]) => t >= a && t < b) || (montage && Math.floor(n) % 2 === 0)
    const blink = (t > b4.gc(3, -.35) && t < b4.gc(3, -.22)) || (t > b4.ge(3, .3) && t < b4.ge(3, .42))
    let vf = say402 ? P.face.red402() : blink ? P.face.blink() : P.face.flat()
    if (t > b2.gm(2, .55) && t < CRASH) vf = P.face.red402()
    if (t > b4.gc(0, -.15) && t < b4.gc(2, -.1)) vf = rate(0)        // 请打分：五颗灰星
    if (t > b4.gc(4, .1) && t < SPIT) vf = Math.floor((t - b4.gc(4)) * 2.5) % 2 ? P.face.door() : P.face.flat()
    if (t > SPIT + .1) vf = P.face.spiral()
    if (t > STARS - .05) vf = rate(Math.min(5, Math.floor(prog(t, STARS - .05, .5) * 5) + 1))  // 小 402 给了五星
    vend.overlay('face', 'vendFace', vf)
    const pz = vend.layers.glass.querySelector('svg')
    pz.style.clipPath = `inset(0 0 ${(clamp((n - 1) / 166) * 100).toFixed(1)}% 0)`
    vend.update(t, { x: VX, y: G, r: shake(t, FRY, 3, 2.2, 30) + shake(t, SPIT - .25, 2, .3, 50) })
    pose(smokeV, { x: VX + 90, y: 330 - ((t - FRY) * 50) % 30, o: prog(t, FRY, .4) * (1 - prog(t, STARS + 1, .6)) }, 'c')
    show(tag, t, b2.gm(2, .6), CRASH, { base: { x: 1150, y: 330 } })

    // 价签：拍按钮时“每口”那一行按下去发亮
    const pr = bump(t, SLAP, .25)
    board.lastChild.style.transform = `scale(${1 - pr * .08})`; board.lastChild.style.filter = `brightness(${1 + pr * .5 + (t > b1.gc(1, .9) && t < b1.ge(1) ? .25 : 0)})`
    board.firstChild.style.filter = `brightness(${t > b1.gc(1) && t < b1.gc(1, .9) ? 1.25 : 1})`
    show(board, t, -1, Infinity, { base: { x: 1010, y: 710, s: .82 } })

    // ---- U 老师：端茶看本子，见怪不怪 ----
    const ux = K(U_keys, t).x
    const uMood = t > X3 && t < X3 + 1.1 ? 'surprised' : t > b4.ge(6, .1) ? 'happy' : 'idle'
    const uTalk = [b2, b3, b4].some(S => S.lines.some(l => l.who === 'U' && t > l.start - .2 && t < l.end + .2))
    U.update(t, { x: ux, y: G - bump(t, X3, .3) * 30 }, uTalk && uMood === 'idle' ? 'explain' : uMood)
    const sip = Math.max(...sips.map(a => bump(t, a, .6)))
    const jolt = shake(t, X3, 14, .8, 45)
    pose(cup, { x: ux - 150, y: G - 125 - sip * 55 + jolt, r: -sip * 35 + jolt, o: 1 }, 'c')
    pose(book, { x: ux + 118, y: G - 100, r: 12, o: 1 }, 'c')

    // ---- 小 402 ----
    const bx = K(B_keys, t).x
    const running = t < 1.25
    let hop = running ? Math.abs(Math.sin(t * 13)) * 26 : 0
    hop += bump(t, SLAP - .2, .35) * 70
    HOPS.forEach((a, k) => { hop += bump(t, a - .05, .45) * (50 + k * 45) })
    hop += bump(t, b3.gc(0, -.1), .4) * 40 + bump(t, STARS - .1, .45) * 70 + bump(t, b4.gc(1, -.05), .35) * 40
    let sy = 1, r = 0
    if (t > X3 - .05 && t < X3 + 1.6) { sy = 1 + .22 * prog(t, X3 - .05, .15) * (1 - prog(t, X3 + 1.2, .3)); r = shake(t, X3 + .1, 7, 1, 50) }
    const chewing = BUY.some(a => t > a + .3 && t < a + .9) || montage
    if (chewing) sy *= 1 - Math.abs(Math.sin(t * 16)) * .05
    if (t > b3.ge(4, -.1) && t < b3.ge(4, .5)) r += shake(t, b3.ge(4, -.1), 5, .5, 40)
    if (t > SQ + .4 && t < b4.ge(3)) r += 5
    let mood = 'idle'
    if (t > b1.gc(5) && t < b1.gc(7)) mood = 'confused'
    if (HOPS.some(a => t > a - .05 && t < a + .8)) mood = 'happy'
    if (t > X3 + 1.0) mood = 'confused'
    if (t > CRASH && t < CALM) mood = 'crash'
    if (t > CALM) mood = 'confused'
    if (t > STAR) mood = 'happy'
    if (t > b3.ge(3, -.2) && t < b4.t0) mood = 'confused'
    if (t > SQ) mood = 'idle'
    if (t > SPIT + .5) mood = 'happy'
    let bf = ''
    if (t > STAR && t < b2.ge(6, 1.4)) bf = P.face.stars()
    if (t > b4.gc(1, -.1) && t < SQ) bf = P.face.emoji('💡')         // “打分？”——有主意了
    if (t > SQ && t < b4.ge(3, .2)) bf = P.face.squint402()
    bot.overlay('face', 'botFace', bf)
    bot.update(t, { x: bx, y: G - hop, sy, r, s: t > HOPS[1] && t < X3 + 1.6 ? 1.06 : 1 }, mood)
    pose(rays, { x: bx, y: G - 160, s: 1 + Math.sin(t * 2) * .04, r: t * 12, o: prog(t, STAR, .3) * (1 - prog(t, STAR + 2.2, .5)) }, 'c')
    // 小 402 抬手一指：一道白箭头射向贩卖机
    const ap = prog(t, b4.gc(2, -.05), .2)
    pose(arrow, { x: bx + 230, y: G - 380, s: lerp(.5, 1, ap), o: ap * (1 - prog(t, b4.gc(3, -.6), .25)) }, 'c')
    show(err, t, CRASH + .15, CALM, { base: { x: bx + 60, y: 420 } })
    pose(smokeB, { x: bx + 40, y: G - 330 - ((t * 40) % 40), o: prog(t, CRASH, .3) * (1 - prog(t, CALM - .3, .4)) * .9 }, 'c')

    // 投币：前三口一枚一枚飞进去，快进时连成一串
    const from = { x: bx + 70, y: G - 150 }
    coins.forEach((co, j) => {
      let k = -1
      if (montage) { const nf = (n - 2) * .5 + j / 3; k = nf - Math.floor(nf) } else { for (const a of BUY) { const p = (t - (a - .35)) / .35; if (p >= 0 && p <= 1 && j === 0) k = p } }
      if (k < 0) { co.style.visibility = 'hidden'; return }
      pose(co, { x: lerp(from.x, SLOT.x, k), y: lerp(from.y, SLOT.y - 230, k) - Math.sin(k * Math.PI) * 140, r: k * 540, o: 1 }, 'c')
    })
    // 吐零钱：从取物口飞到小 402 手里，最后举高
    const ck = prog(t, SPIT, .6), held = t > SPIT + .6
    const top = STARS - .15
    pose(change, held ? { x: bx + 10, y: G - 330 - easeOut(prog(t, top, .3)) * 90 + Math.sin(t * 6) * 5 - bump(t, top, .45) * 70, o: 1 - prog(t, END + .1, .3) }
      : { x: lerp(SLOT.x, bx + 10, ck), y: lerp(SLOT.y, G - 330, ck) - Math.sin(ck * Math.PI) * 240, r: Math.sin(ck * 12) * 15, o: ck > 0 ? 1 : 0 }, 'c')

    // ---- 屏幕层 ----
    show(egg, t, b1.gc(1, .4), b2.t0, { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    num.textContent = Math.max(1, Math.floor(n))
    show(cnt, t, BUY[0] + .2, PRINT, { base: { x: 1640, y: 190, s: 1 + (montage ? bump((n % 1), 0, 1) * .04 : 0) } })
    pose(rc, { x: 1240, y: lerp(-640, 110, easeOut(prog(t, PRINT, 1.6))) - easeIn(prog(t, b4.t0, .6)) * 900, r: 2, o: t > PRINT ? 1 : 0 }, 'tl')
    look.update()   // 接触阴影：在所有角色更新之后
    card.style.opacity = prog(t, END - .1, .6).toFixed(3)
    card.style.visibility = t > END - .1 ? 'visible' : 'hidden'
  }

  /** 已买的口数：前两口逐口加，之后快进到 167 */
  function count(t) {
    if (t < BUY[0]) return 0
    if (t < BUY[1]) return 1
    if (t < M0) return 2
    return 2 + 165 * easeIn(prog(t, M0, M1 - M0))
  }
}

/** 贩卖机屏幕上的五星评分：n 颗点亮 */
const rate = n => `<div class="scr" style="gap:3cqw;font:900 36cqh/1 sans-serif">${[0, 1, 2, 3, 4].map(i => `<span style="color:${i < n ? '#ffd23f' : '#4a5178'}">★</span>`).join('')}</div>`

/** 片尾：署名、非官方声明、音乐与声音致谢 */
function endCard() {
  return h('div', { style: { position: 'absolute', inset: '0', background: 'radial-gradient(900px 600px at 50% 30%, #2a2050, #0d0b1a)', display: 'flex', alignItems: 'center', justifyContent: 'center' } },
    h('div', { style: { width: '1500px', textAlign: 'center', color: '#fff' } },
      h('div', { style: { font: '900 92px var(--cn)', letterSpacing: '4px' } }, L('下课以后', 'After Class')),
      h('div', { style: { font: '700 40px var(--num)', color: '#ffd23f', margin: '6px 0 34px' } }, L('After Class · 第 1 集《到！》', 'Ep. 1 "Here!"')),
      h('div', { style: { font: '600 34px/1.7 var(--cn)', color: 'rgba(255,255,255,.85)' } },
        h('div', {}, L('作者个人原创 · 非官方 · 与 Circle 无关联', 'Original work by the author · Unofficial · Not affiliated with Circle')),
        h('div', {}, 'Author: Captain@mycndota'),
        h('div', { style: { fontSize: '28px', color: 'rgba(255,255,255,.6)' } }, 'Music: "Lobby Time" by Kevin MacLeod (incompetech.com) · CC BY 4.0'),
        h('div', { style: { fontSize: '28px', color: 'rgba(255,255,255,.6)' } }, L('配音：AI 复刻音色，声音样本来自 AISHELL-3（Apache-2.0）', 'Voices: AI voice cloning from AISHELL-3 samples (Apache-2.0)')),
        h('div', { style: { fontSize: '26px', color: 'rgba(255,255,255,.45)', marginTop: '18px' } }, L('故事发生在作者网站上的“不夜城”，城里的灯跟着 Arc 链上的真实交易亮', "Set in Night City, the author's website, where the lights follow real transactions on the Arc chain")))))
}
