// 第 3 集《收到了吗？》一镜到底：不夜城钟楼下一个场景，小 402、橙叔、闪电。
// 道具前后呼应：热茶（开场冒热气 → 结尾凉了）、煮蛋计时器（定一个钟头 → 结尾才响）、闪电的大印章（每笔钱盖一个绿 ✓）。
// 橙叔一直不信的伏笔：第一次盖章时帽子被风吹下盖住眼睛；小 402 把硬币藏到身后，直到“收到三回了”才亮出来。
// 段落 b1–b4 只提供台词时间（剧本见 docs/video/after-class/ep03-stamp-script.md）
import { K, pose, show, prog, bump, shake, lerp, clamp, easeIn, easeOut, easeInOut, talking, h, frag, L } from '../src/core.js'
import { LOOK2, setupLook } from '../src/look.js'
import { Actor } from '../src/cast.js'
import * as P from '../src/props.js'

const G = 930                              // 脚底高度
const UBX = 430, US = 270, U_SIT = G - 34  // 橙叔坐在长椅上的位置、尺寸、坐姿脚底
const BX = 920, BS = 230                   // 小 402
const ZS = 260, OFF = 2350                 // 闪电尺寸、画面外的位置
const CUP = { x: 650, y: G - 98 }          // 热茶放在长椅右端
const TIMER = { x: 255, y: G - 104 }       // 煮蛋计时器放在长椅左端
const CLOCK = { x: 700, y: 400 }           // 钟楼大钟中心（放低，推近时不被切掉）
const UHAND = { x: UBX + 135, y: G - 175 } // 橙叔弹硬币的手
const BHAND = { x: BX - 125, y: G - 165 }  // 小 402 接硬币的手
const BACK = { x: BX + 45, y: G - 150 }    // 藏在身后

export function build(root, { b1, b2, b3, b4, end }) {
  const world = h('div', { style: { position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px', transformOrigin: '0 0' } })
  const ui = h('div', { style: { position: 'absolute', inset: '0' } })
  root.append(world, ui)
  const look = setupLook(root, world, ui, 'clock')   // 画面风格：远景图、视差、接触阴影、轮廓光、暗角
  world.append(P.bg('clock', { plate: LOOK2 }))
  const put = (layer, node, z) => { node.classList.add('p'); node.style.zIndex = z; layer.append(node); return node }
  const actor = (who, size, z, o = {}) => { const a = new Actor(who, size, { z, ...o }); world.append(a.el); return a }

  const tower = put(world, clockTower(), 1)
  const minute = tower.querySelector('.mh'), hour = tower.querySelector('.hh')
  const streaks = Array.from({ length: 7 }, () => put(world, bgStreak(), 2))   // 时间流逝时背景里闪电不停盖章
  const ticks = Array.from({ length: 7 }, () => put(world, P.stamp(34), 2))
  put(world, bench(), 3)
  const uncle = actor('unclebBare', US, 4, { voice: 'uncleb' })   // 不带帽子的本体，帽子只用下面那顶（被风吹下来时头顶不会再留一顶）
  const hat = put(world, hatCover(), 5)
  const watch = put(world, pocketWatch(), 6)
  const timer = put(world, eggTimer(), 6), dial = timer.querySelector('.dial')
  const rings = put(world, frag('<svg width="160" height="90" viewBox="-80 -45 160 90"><path d="M-46 -10 q-14 10 0 22 M-60 -22 q-24 22 0 44 M46 -10 q14 10 0 22 M60 -22 q24 22 0 44" stroke="#ffd23f" stroke-width="6" fill="none" stroke-linecap="round"/></svg>'), 6)
  const cup = put(world, P.teacup(86), 7), steam = cup.querySelector('.steam')
  const bot = actor('bot402', BS, 8)
  const zap = actor('zap', ZS, 9)
  const trail = put(world, h('div', { style: { width: '420px', height: '120px', borderRadius: '60px', background: 'linear-gradient(90deg, rgba(58,214,255,0), rgba(58,214,255,.55))', filter: 'blur(6px)' } }), 8)
  const seal = put(world, bigStamp(), 10)
  const coins = [0, 1, 2].map(() => put(world, coinLabeled(), 9))
  const price = put(world, P.sticker('$1', { bg: '#ffd23f', color: '#2b2340', fs: 46, rot: 4 }), 12)
  const badge = put(world, P.sticker(L('盖章 · STAMP', 'STAMP · LEGIT'), { bg: '#3ccf6e', fs: 30, rot: -4 }), 12)
  const egg1 = put(ui, P.egg(L('比特币平均约 10 分钟出一个块', 'Bitcoin: about one block every 10 minutes, on average')), 19)
  const egg2 = put(ui, P.egg(L('大额转账常等 6 个确认才放心', 'Big Bitcoin transfers often wait for 6 confirmations')), 19)
  const egg3 = put(ui, P.egg(L('Arc：不到 1 秒最终确认，不用等好几个块', 'Arc: final in under 1 second. No waiting for extra blocks')), 19)
  const egg4 = put(ui, P.egg(L('退钱＝收钱的一方再转一笔；手续费用 USDC 付，平时约 $0.001', 'A refund is a new transfer from the receiver. Fees on Arc are paid in USDC, usually about $0.001')), 19)
  const card = put(ui, endCard(), 30)

  // ---- 关键时刻（全局秒）----
  const ENTER = .0, HANDOFF = b1.ge(0, -.1)                    // 小 402 小跑进场、把茶放到长椅上
  const PAY = [b1.ge(1, .05), b2.ge(5, .05), b3.ge(1, -.25)]   // 橙叔三次弹出硬币
  const FLY = .45
  const HATDROP = b1.gc(2, .2), HATFIX = b2.t0 + .1           // 风吹帽子盖住眼睛 → 扶正
  const HIDE = b1.gc(3, -.05)                                  // 小 402 把硬币藏到身后
  const WIND = b2.gc(1, .45)                                   // 拧计时器
  const SHOWSTACK = b3.gc(4, -.1)                              // 亮出三枚
  const REACH = b3.gc(5, -.05), BLOCK = b3.gc(6, -.15), SLUMP = b3.ge(6, .4)   // 第 18 句删了，只留瘫回长椅的动作
  const IDEA = b4.gc(0, -.3)
  const FLICK = b4.gc(1, .7), BITE = FLICK + .3                // 弹回两枚；自己那枚被咬一口
  const PAT = b4.gc(3, .3), SIT = b4.ge(4, .15)
  const LAPSE = b4.ge(4, .3), LAPSE_D = b4.gc(5, -1.3) - LAPSE  // 分针转一圈
  const RING = b4.gc(5, -1.25)
  const END = end.t0

  // 闪电每次来去：a 冲进来，s 印章落下，l 冲出去；x 为站位；back 为绕到小 402 身后（画在它后面）
  const visit = (S, i, x, o = {}) => ({ a: S.gc(i, -.32), s: S.gc(i, .2), l: S.ge(i, -.02), x, ...o })
  const V = [
    visit(b1, 2, BX + 215, { hit: [0] }),
    visit(b1, 4, BX + 270, { a: b1.gc(4, -.3), s: null, badge: true }),
    visit(b2, 2, BX + 270, { s: null }),
    visit(b3, 0, BX + 150, { back: true, hit: [1] }),
    visit(b3, 3, BX + 150, { back: true, hit: [2] }),
    visit(b3, 6, 815, { a: b3.gc(6, -.3), s: null, l: b3.ge(6, .25), block: true, back: true }),
    visit(b4, 2, UBX + 260, { hit: [1, 2] }),
  ]
  const stampAt = [V[0].s, V[3].s, V[4].s]                     // 三枚硬币各自第一次盖章的时间
  const refundStamp = V[6].s

  // ---- 镜头：x、y 为画面中心对准的世界坐标，s 为放大倍数 ----
  const camKeys = [[0, { x: 760, y: 640, s: 1.3 }]]
  const move = (a, b, v) => { camKeys.push([a, { ...camKeys.at(-1)[1], e: undefined }], [b, v]) }
  move(b1.gc(2, -.5), b1.gc(2, -.1), { x: 860, y: 610, s: 1.1 })      // 闪电第一次冲进来
  move(b1.gc(3, -.2), b1.gc(3, .25), { x: 900, y: 670, s: 1.32 })     // 小 402：又是外卖小哥？！
  move(b1.gc(4, -.35), b1.gc(4, .1), { x: 980, y: 600, s: 1.12 })     // 闪电亮工牌
  move(b2.t0, b2.t0 + .6, { x: 470, y: 690, s: 1.42 })                // 橙叔：想当年（怀表）
  move(b2.gc(1, .1), b2.gc(1, .6), { x: 420, y: 720, s: 1.35 })       // 拧计时器
  move(b2.gc(2, -.45), b2.gc(2, -.05), { x: 860, y: 610, s: 1.1 })    // 闪电：这儿盖一个就算数
  move(b2.gc(3, -.2), b2.gc(3, .3), { x: 660, y: 650, s: 1.25 })      // 两人：收到了吗？到！
  move(b3.gc(0, -.45), b3.gc(0, -.05), { x: 860, y: 610, s: 1.1 })    // 全景：叮、叮
  move(SHOWSTACK - .2, SHOWSTACK + .3, { x: 880, y: 650, s: 1.38 })   // 推近一摞三枚
  move(REACH - .1, REACH + .4, { x: 740, y: 640, s: 1.22 })           // 橙叔伸手
  move(BLOCK + .3, BLOCK + .8, { x: 760, y: 650, s: 1.34 })           // 印章挡住手，停一拍
  move(SLUMP - .1, SLUMP + .4, { x: 470, y: 700, s: 1.4 })            // 我的两块钱啊
  move(b4.t0 + .1, b4.t0 + .6, { x: 860, y: 660, s: 1.35 })           // 小 402 有主意了
  move(FLICK - .3, FLICK + .2, { x: 700, y: 640, s: 1.18 })           // 弹回两枚 + $0.999
  move(b4.gc(2, -.4), b4.gc(2, -.05), { x: 760, y: 620, s: 1.12 })    // 闪电盖回款
  move(b4.gc(3, -.2), b4.gc(3, .3), { x: 560, y: 690, s: 1.35 })      // 好孩子
  move(b4.ge(4, -.4), LAPSE + .9, { x: 960, y: 540, s: 1 })           // 拉远：时间流逝
  move(b4.gc(6, -.25), b4.gc(6, .35), { x: 580, y: 700, s: 1.32 })    // 早算数了。茶都凉了。

  /** 闪电此刻的位置与朝向 */
  function zapAt(t) {
    for (const v of V) {
      if (t < v.a || t > v.l + .3) continue
      const inn = easeOut(prog(t, v.a, .24)), out = easeIn(prog(t, v.l, .22))
      const x = t < v.l ? lerp(OFF, v.x, inn) : lerp(v.x, OFF, out)
      const speed = t < v.l ? (inn > 0 && inn < 1 ? 1 - inn : 0) : (out > 0 && out < 1 ? out : 0)
      return { x, v, speed, leaving: t >= v.l, o: 1 }
    }
    return { x: OFF, v: null, speed: 0, leaving: false, o: 0 }
  }

  look.ground(bot, G); look.ground(zap, G)   // 橙叔坐在长椅上，不画地面阴影

  return t => {
    // 镜头
    const c = K(camKeys, t), s = c.s, cx = clamp(c.x, 960 / s, 1920 - 960 / s), cy = clamp(c.y, 540 / s, 1080 - 540 / s)
    world.style.transform = `scale(${s.toFixed(4)}) translate(${(960 / s - cx).toFixed(2)}px,${(540 / s - cy).toFixed(2)}px)`
    look.camera(cx, cy, s)

    // ---- 钟楼：分针平时慢慢走，时间流逝时整整转一圈 ----
    const lapse = easeInOut(prog(t, LAPSE, LAPSE_D))
    minute.setAttribute('transform', `rotate(${(60 + t * .5 + lapse * 360).toFixed(2)} ${CLOCK.x} ${CLOCK.y})`)
    hour.setAttribute('transform', `rotate(${(300 + t * .04 + lapse * 30).toFixed(2)} ${CLOCK.x} ${CLOCK.y})`)
    streaks.forEach((sk, i) => {
      const a = LAPSE + .25 + i * (LAPSE_D - .6) / streaks.length, k = prog(t, a, .3)
      pose(sk, { x: lerp(2000, 1020, easeOut(k)), y: 770 + (i % 3) * 16, s: .45, o: k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0 }, 'c')
      show(ticks[i], t, a + .2, a + .55, { base: { x: 1100 + ((i * 263) % 680), y: 735 + (i % 3) * 16 } })
    })

    // ---- 橙叔 ----
    const reach = easeOut(prog(t, REACH, .3)) * (1 - easeIn(prog(t, SLUMP, .35)))
    const ux = lerp(UBX, 520, reach)
    const flick = PAY.reduce((m, a) => m + bump(t, a - .15, .35), 0)
    const uy = U_SIT - reach * 26 - flick * 8 + Math.abs(shake(t, SLUMP + .35, 10, .5, 30))
    const ur = -reach * 8 + shake(t, RING, 2, 1, 30) - bump(t, PAT - .1, .5) * 6
    uncle.update(t, { x: ux, y: uy, r: ur })
    // 帽子：风一吹盖住眼睛，b2 开头扶正；随呼吸、说话和本体一起伸缩
    const br = Math.sin(t * 2.4 + uncle.blinkOff) * .012, sq = talking('uncleb', t) ? Math.sin(t * 26) * .035 : 0
    const drop = easeOut(prog(t, HATDROP, .25)) * (1 - easeOut(prog(t, HATFIX, .35)))
    pose(hat, { x: ux, y: uy, dy: drop * 56, r: ur + shake(t, HATDROP, 9, .7, 24) + drop * 4, sx: 1 - br * .5, sy: 1 + br + sq }, 'bc')
    // 怀表：说“想当年”时打开，第 13 句再看一次
    const wOn = (t > b2.gc(0, .2) && t < b2.ge(0, .5)) || (t > b3.gc(1, -.15) && t < b3.ge(1, .2))
    pose(watch, { x: ux + 125, y: uy - 150 + Math.sin(t * 3) * 3, r: -10, s: 1 + bump(t, b2.gc(0, .55), .3) * .15, o: wOn ? 1 : 0 }, 'c')
    // 煮蛋计时器：拧到 60，时间流逝时走回 0，响铃
    const wound = easeOut(prog(t, WIND, .8))
    const back = easeInOut(prog(t, LAPSE, RING - LAPSE))
    dial.setAttribute('transform', `rotate(${(-300 * wound + (t > WIND + .8 ? (t - WIND - .8) * 1.2 : 0) * (1 - back) + 300 * back * wound).toFixed(1)})`)
    pose(timer, { ...TIMER, r: shake(t, RING, 8, 1.1, 44), y: TIMER.y - bump(t, RING, .25) * 10 }, 'c')
    pose(rings, { x: TIMER.x, y: TIMER.y - 10, s: 1 + Math.sin(t * 30) * .06, o: t > RING && t < RING + 1.1 ? 1 : 0 }, 'c')

    // ---- 小 402 ----
    const bKeys = [[0, { x: 2150 }], [.55, { x: BX, e: easeOut }], [PAT - .75, { x: BX }], [PAT - .2, { x: 735 }], [SIT, { x: 735 }], [SIT + .4, { x: 700 }]]
    const bx = K(bKeys, t).x
    const moving = t < .55 || (t > PAT - .75 && t < PAT - .2) || (t > SIT && t < SIT + .4)
    let hop = moving ? Math.abs(Math.sin(t * 13)) * 22 : 0
    hop += bump(t, b1.gc(3, -.05), .35) * 70 + bump(t, b2.gc(4, -.05), .3) * 50 + bump(t, b3.gc(2, -.05), .2) * 25
    hop += bump(t, SHOWSTACK, .4) * 60 + bump(t, IDEA, .4) * 40 + bump(t, b4.gc(6, -.15), .35) * 30
    const sit = easeOut(prog(t, SIT, .4))
    const by = G - hop - sit * 62
    let br2 = shake(t, b1.gc(3, 0), 7, .6, 36) + bump(t, PAT, .5) * 6
    let mood = 'happy'
    if (t > b1.gc(3, -.1)) mood = 'confused'
    if (t > b1.ge(4, .2)) mood = 'idle'
    if (t > b2.gc(4, -.1) && t < b2.ge(4, .4)) mood = 'happy'
    if (t > b3.t0) mood = 'idle'
    if (t > SHOWSTACK - .1) mood = 'happy'
    if (t > REACH) mood = 'confused'
    if (t > IDEA) mood = 'happy'
    if (t > SIT + .3) mood = 'idle'
    let face = ''
    if (t > IDEA && t < b4.ge(0, .2)) face = P.face.emoji('💡')
    if (t > LAPSE + .6 && t < b4.gc(6, -.3)) face = P.face.emoji('💤')
    bot.overlay('face', 'botFace', face)
    bot.update(t, { x: bx, y: by, r: br2 }, mood)
    show(price, t, .35, PAY[0] + FLY, { base: { x: bx + 40, y: by - 300 } })
    // 热茶：小 402 端进来，放到长椅右端；时间流逝时不再冒热气
    const hk = easeOut(prog(t, HANDOFF, .4))
    const inHand = { x: bx - 115, y: by - 175 }
    pose(cup, { x: lerp(inHand.x, CUP.x, hk), y: lerp(inHand.y, CUP.y, hk) - Math.sin(hk * Math.PI) * 40 }, 'c')
    steam.style.opacity = (.6 * (1 - prog(t, LAPSE, LAPSE_D * .7))).toFixed(2)

    // ---- 闪电 ----
    const z = zapAt(t), v = z.v
    zap.flip = !z.leaving
    zap.el.style.zIndex = v?.back ? 7 : 9
    const zy = G - (z.speed > .02 ? Math.abs(Math.sin(t * 16)) * 14 : Math.abs(Math.sin(t * 7)) * 4)
    zap.update(t, { x: z.x, y: zy, r: (z.leaving ? 10 : -10) * z.speed, o: z.o })
    pose(trail, { x: z.x + (z.leaving ? -240 : 240), y: G - 140, sx: z.leaving ? 1 : -1, o: z.speed * 1.4 }, 'c')
    trail.style.zIndex = v?.back ? 6 : 8
    // 大印章：拿在手里；落章那一下砸到硬币上；第 17 句举起来挡住橙叔的手
    let sealPos = { x: z.x - 120, y: G - 195, s: 1, r: -15, o: z.o }
    if (v?.s != null) {
      const target = coinPos(v.hit[0], t)
      const k = bump(t, v.s - .12, .32)
      sealPos = { ...sealPos, x: lerp(sealPos.x, target.x, k), y: lerp(sealPos.y, target.y - 40, k), r: lerp(-15, 0, k), s: 1 + k * .25 }
    }
    if (v?.block) { const k = easeOut(prog(t, BLOCK, .2)); sealPos = { ...sealPos, x: lerp(sealPos.x, 662, k), y: lerp(sealPos.y, G - 250, k), s: 1 + k * .8, r: lerp(-15, 0, k) } }
    pose(seal, sealPos, 'c')
    seal.style.zIndex = v?.back && !v.block ? 7 : 10
    show(badge, t, V[1].a + .35, V[1].l, { base: { x: V[1].x - 10, y: G - 120 } })

    // ---- 硬币 ----
    coins.forEach((cn, i) => {
      const p = coinPos(i, t)
      const behind = t > HIDE && t < SHOWSTACK && !(i === 0 && t < HIDE)
      cn.style.zIndex = behind ? 7 : 11
      const firstHit = stampAt[i], again = i > 0 ? refundStamp : Infinity
      cn.querySelector('.chk').style.opacity = t > firstHit ? 1 : 0
      const pulse = bump(t, firstHit, .3) * .3 + bump(t, again, .3) * .3 + (i === 0 ? bump(t, BITE, .4) * .35 : 0)
      const bitten = i === 0 && t > BITE
      cn.querySelector('.cw').style.webkitMaskImage = bitten ? 'radial-gradient(circle 15px at 14% 14%, transparent 97%, #000 100%)' : 'none'
      cn.querySelector('.amt').textContent = bitten ? '$0.999' : '$1'
      const gone = 1 - prog(t, b4.gc(3, i === 0 ? -.45 : -.6), .3)   // 小 402 走过去之前先收起来
      pose(cn, { ...p, s: 1 + pulse, r: Math.sin(t * 6 + i) * 6, o: t > PAY[i] ? gone : 0 }, 'c')
    })

    /** 亮出来时三枚一字排开（标价不叠在一起） */
    function stackAt(i) { return { x: BX - 255 + i * 82, y: G - 262 - (i % 2) * 18 } }
    /** 第 i 枚硬币此刻的位置 */
    function coinPos(i, tt) {
      const from = { x: UHAND.x, y: UHAND.y }
      const land = i === 0 ? BHAND : BACK
      const fk = prog(tt, PAY[i], FLY)
      let p = tt < PAY[i] + FLY ? { x: lerp(from.x, land.x, fk), y: lerp(from.y, land.y, fk) - Math.sin(fk * Math.PI) * 120 } : { ...land }
      if (i === 0 && tt > HIDE) { const k = easeOut(prog(tt, HIDE, .25)); p = { x: lerp(BHAND.x, BACK.x, k), y: lerp(BHAND.y, BACK.y, k) } }
      if (tt > SHOWSTACK) { const k = easeOut(prog(tt, SHOWSTACK, .3)); const st = stackAt(i); p = { x: lerp(p.x, st.x, k), y: lerp(p.y, st.y, k) } }
      if (i > 0 && tt > FLICK) {
        const a = FLICK + (i - 1) * .12, k = prog(tt, a, .45)
        const dst = { x: UBX + 95 + (i - 1) * 100, y: U_SIT - 180 }
        const st = stackAt(i)
        p = { x: lerp(st.x, dst.x, easeOut(k)), y: lerp(st.y, dst.y, k) - Math.sin(k * Math.PI) * 110 }
      }
      if (i === 0 && tt > FLICK) { const k = easeOut(prog(tt, FLICK, .3)); const st = stackAt(0); p = { x: lerp(st.x, K(bKeys, tt).x - 135, k), y: lerp(st.y, G - 255, k) } }
      return p
    }

    // ---- 屏幕层 ----
    show(egg1, t, b2.gc(0, .3), b2.ge(0, .4), { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    show(egg2, t, b2.gc(1, .2), b2.ge(1, .4), { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    show(egg3, t, b2.gc(2, .2), b2.ge(3), { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    show(egg4, t, FLICK, b4.ge(3), { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    look.update()   // 接触阴影：在所有角色更新之后
    card.style.opacity = prog(t, END - .1, .6).toFixed(3)
    card.style.visibility = t > END - .1 ? 'visible' : 'hidden'
  }
}

/** 钟楼：塔身、尖顶、大钟（时针 .hh、分针 .mh 由舞台按时间转动） */
function clockTower() {
  const { x, y } = CLOCK
  let marks = ''
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; marks += `<rect x="${x - 4}" y="${y - 104}" width="8" height="${i % 3 ? 14 : 24}" rx="3" fill="#2b2340" transform="rotate(${i * 30} ${x} ${y})"/>` }
  return frag(`<svg width="1920" height="1080" viewBox="0 0 1920 1080" style="left:0;top:0">
  <path d="M${x - 150} ${y - 138} L${x} ${y - 280} L${x + 150} ${y - 138}Z" fill="#2a2f55"/><rect x="${x - 135}" y="${y - 142}" width="270" height="${740 - y + 142}" fill="#262c4e"/>
  <rect x="${x - 135}" y="${y - 142}" width="270" height="18" fill="#353c68"/>
  ${[x - 70, x + 34].map(wx => `<path d="M${wx} 700 V${y + 190} a18 18 0 0 1 36 0 V700Z" fill="#1a1f3a" stroke="#ffd98a" stroke-width="3" opacity=".8"/>`).join('')}
  <circle cx="${x}" cy="${y}" r="128" fill="#353c68"/><circle cx="${x}" cy="${y}" r="116" fill="#f4ecd2" style="filter:drop-shadow(0 0 22px rgba(255,217,138,.55))"/>${marks}
  <path class="hh" d="M${x} ${y + 12} V${y - 62}" stroke="#2b2340" stroke-width="13" stroke-linecap="round"/>
  <path class="mh" d="M${x} ${y + 16} V${y - 96}" stroke="#2b2340" stroke-width="8" stroke-linecap="round"/>
  <circle cx="${x}" cy="${y}" r="11" fill="#ff5d8a"/></svg>`)
}
/** 背景里一闪而过的闪电残影 */
function bgStreak() {
  return h('div', { style: { width: '260px', height: '46px', borderRadius: '23px', background: 'linear-gradient(90deg, rgba(58,214,255,.6), rgba(58,214,255,0))', filter: 'blur(3px)' } })
}
/** 长椅 */
function bench() {
  return frag(`<svg width="1920" height="1080" viewBox="0 0 1920 1080" style="left:0;top:0">
  <rect x="210" y="${G - 172}" width="570" height="22" rx="8" fill="#8a5a34"/><rect x="210" y="${G - 140}" width="570" height="18" rx="8" fill="#7a4a26"/>
  <rect x="200" y="${G - 76}" width="590" height="22" rx="8" fill="#9a6a40"/>
  ${[240, 740].map(lx => `<rect x="${lx}" y="${G - 172}" width="16" height="172" rx="6" fill="#3a3f5e"/>`).join('')}</svg>`)
}
/** 橙叔的鸭舌帽（盖在原帽子上，风一吹往下滑盖住眼睛） */
function hatCover() {
  return frag(`<svg width="${US}" height="${US * 340 / 300}" viewBox="0 -20 300 340" style="overflow:visible"><path d="M66 124 Q70 40 150 34 Q230 40 234 124 Z" fill="#6b6f80"/><circle cx="150" cy="38" r="8" fill="#555a6b"/><path d="M206 116 Q256 110 268 128 Q232 130 208 126Z" fill="#555a6b"/><path d="M68 122 H232" stroke="#4a4e5e" stroke-width="7"/></svg>`)
}
/** 怀表 */
function pocketWatch() {
  return frag('<svg width="84" height="96" viewBox="-42 -54 84 96"><path d="M0 -40 q-30 -14 -40 6" stroke="#c9a24a" stroke-width="4" fill="none"/><rect x="-6" y="-48" width="12" height="10" rx="3" fill="#c9a24a"/><circle r="34" fill="#c9a24a"/><circle r="27" fill="#fff8e6"/><path d="M0 0 V-18 M0 0 L12 6" stroke="#2b2340" stroke-width="4" stroke-linecap="round"/></svg>')
}
/** 煮蛋计时器：蛋形，转盘 .dial */
function eggTimer() {
  return frag(`<svg width="96" height="110" viewBox="-48 -60 96 110"><ellipse cy="6" rx="38" ry="44" fill="#fff6dc"/><ellipse cy="-6" rx="34" ry="26" fill="#ffd23f"/>
  <g class="dial"><circle cy="-6" r="22" fill="#fff"/>${Array.from({ length: 12 }, (_, i) => `<rect x="-1.5" y="-26" width="3" height="${i % 3 ? 4 : 7}" fill="#2b2340" transform="rotate(${i * 30} 0 -6) translate(0 0)"/>`).join('')}<path d="M0 -6 V-24" stroke="#ff3b4f" stroke-width="4" stroke-linecap="round"/></g>
  <rect x="-12" y="-56" width="24" height="10" rx="4" fill="#c9a24a"/></svg>`)
}
/** 闪电的大印章 */
function bigStamp() {
  return frag('<svg width="110" height="130" viewBox="-55 -70 110 130"><rect x="-12" y="-68" width="24" height="46" rx="10" fill="#7a4a26"/><rect x="-36" y="-26" width="72" height="30" rx="8" fill="#5a3a22"/><rect x="-46" y="4" width="92" height="22" rx="6" fill="#3ccf6e"/><path d="M-14 15 l8 8 l18 -16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>')
}
/** 硬币：蓝色美元币 + 金额 + 盖章后的绿 ✓ */
function coinLabeled() {
  const chk = P.stamp(36); chk.classList.add('chk')
  Object.assign(chk.style, { position: 'absolute', right: '-14px', top: '-10px', opacity: 0 })
  const cw = h('div.cw', { style: { position: 'relative', width: '84px', height: '84px' } }, P.coin(84), chk)
  return h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' } }, cw,
    h('div.amt', { style: { font: '900 38px var(--num)', color: '#ffd23f', textShadow: '0 2px 6px #000, 0 0 3px #000' } }, '$1'))
}

/** 片尾：署名、非官方声明、音乐与声音致谢 */
function endCard() {
  return h('div', { style: { position: 'absolute', inset: '0', background: 'radial-gradient(900px 600px at 50% 30%, #2a2050, #0d0b1a)', display: 'flex', alignItems: 'center', justifyContent: 'center' } },
    h('div', { style: { width: '1500px', textAlign: 'center', color: '#fff' } },
      h('div', { style: { font: '900 92px var(--cn)', letterSpacing: '4px' } }, L('下课以后', 'After Class')),
      h('div', { style: { font: '700 40px var(--num)', color: '#ffd23f', margin: '6px 0 34px' } }, L('After Class · 第 3 集《收到了吗？》', 'Ep. 3 "No Backsies"')),
      h('div', { style: { font: '600 34px/1.7 var(--cn)', color: 'rgba(255,255,255,.85)' } },
        h('div', {}, L('作者个人原创 · 非官方 · 与 Circle 无关联', 'Original work by the author · Unofficial · Not affiliated with Circle')),
        h('div', {}, 'Author: Captain@mycndota'),
        h('div', { style: { fontSize: '28px', color: 'rgba(255,255,255,.6)' } }, 'Music: "Lobby Time" by Kevin MacLeod (incompetech.com) · CC BY 4.0'),
        h('div', { style: { fontSize: '28px', color: 'rgba(255,255,255,.6)' } }, L('配音：AI 复刻音色，声音样本来自 AISHELL-3（Apache-2.0）', 'Voices: AI voice cloning from AISHELL-3 samples (Apache-2.0)')),
        h('div', { style: { fontSize: '26px', color: 'rgba(255,255,255,.45)', marginTop: '18px' } }, L('故事发生在作者网站上的“不夜城”，城里的灯跟着 Arc 链上的真实交易亮', "Set in Night City, the author's website, where the lights follow real transactions on the Arc chain")))))
}
