// 第 4 集《这次一定——》一镜到底：不夜城发射台一个场景，小 402、U 老师、窜天猴。
// 道具前后呼应：便利贴（名字谁都能贴：窜天猴一路改名 → U 老师给小 402 也贴一张 → 结尾“窜天猴”落到 U 老师头上）、
// 背上的地址牌（U 老师的真地址 vs 窜天猴现抄的首尾相同的假地址）、放大镜（第 2 集同款）、小 402 的 $0.999（还完变 $0.997）。
// 段落 b1–b4 只提供台词时间（剧本见 docs/video/after-class/ep04-rename-script.md）
import { K, pose, show, prog, bump, shake, lerp, clamp, easeIn, easeOut, easeInOut, h, frag, L, Q } from '../src/core.js'
import { Actor } from '../src/cast.js'
import * as P from '../src/props.js'

const G = 930                         // 脚底高度
const UX = 500, US = 270              // U 老师站位、尺寸
const BX = 960, BS = 230              // 小 402
const MX = 1400, MS = 260             // 窜天猴
const UPL = { x: UX, y: G - 118 }     // U 老师背上地址牌中心
const MPL = { x: MX, y: G - 150 }     // 窜天猴背上抄本中心
const PAD = { x: 1700, y: 300 }       // 发射架顶端（窜天猴从这里落下）

// 地址（虚构，不对应任何真实账户）：两行各 5 组；窜天猴的抄本只有第一组和最后一组一样
const REAL = ['0x7A3F', '9C21', 'B4E8', '15D6', '0F3A', 'C772', '9E14', 'A06B', '8E05', '0D42']
const FAKE = ['0x7A3F', '6E0B', '22C9', 'F781', '3D5A', '91BE', '07F4', 'C3A8', '5B6D', '0D42']
// 试验风格（?look=2）：AI 生成的远景图（RunningHub · Qwen-Image）+ 视差 + 接触阴影 + 角色轮廓光；不带参数时与正式版完全相同
const LOOK2 = Q.get('look') === '2'

export function build(root, { b1, b2, b3, b4, end }) {
  const world = h('div', { style: { position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px', transformOrigin: '0 0' } })
  const ui = h('div', { style: { position: 'absolute', inset: '0' } })
  const far = h('div', { style: { position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px', transformOrigin: '50% 50%' } })
  if (LOOK2) far.append(h('img', { src: 'assets/bg/launch-far.jpg', style: { position: 'absolute', left: '-192px', top: '-110px', width: '2304px', height: '1285px', filter: 'blur(1.4px) brightness(.8) saturate(.9)' } }))   // 远景略暗略虚：景深，角色更突出
  root.append(far, world, ui)
  world.append(P.bg('launch', { plate: LOOK2 }))
  const put = (layer, node, z) => { node.classList.add('p'); node.style.zIndex = z; layer.append(node); return node }
  const actor = (who, size, z, o = {}) => { const a = new Actor(who, size, { z, ...o }); world.append(a.el); return a }

  put(world, gantry(), 1)
  const shadows = LOOK2 ? [0, 1, 2].map(() => put(world, frag('<svg width="260" height="60" viewBox="-130 -30 260 60"><defs><filter id="sh" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter></defs><ellipse rx="100" ry="14" fill="#05030c" opacity=".55" filter="url(#sh)"/></svg>'), 4)) : []
  const u = actor('U', US, 5)
  const cup = put(world, P.teacup(78), 6), steam = cup.querySelector('.steam')
  const uPlate = put(world, plate(REAL, false), 6)
  const bot = actor('bot402', BS, 7)
  const soot = put(world, frag('<svg width="150" height="190" viewBox="-75 -95 150 190"><g fill="#231d33"><ellipse cx="18" cy="-40" rx="46" ry="34" opacity=".8"/><ellipse cx="34" cy="10" rx="36" ry="44" opacity=".75"/><ellipse cx="6" cy="58" rx="40" ry="26" opacity=".7"/><circle cx="-26" cy="-70" r="12" opacity=".6"/><circle cx="-30" cy="30" r="9" opacity=".55"/></g></svg>'), 8)   // 被熏黑的一侧
  const coin = put(world, coinLabeled(), 9)
  const pay = put(world, P.sticker('0.001', { bg: '#3f8cf0', fs: 30, rot: -4 }), 12)
  const moonie = actor('moonieBare', MS, 5, { voice: 'moonie' })
  const mPlate = put(world, plate(FAKE, true), 6)
  const marker = put(world, frag('<svg width="80" height="24" viewBox="0 0 80 24"><rect x="0" y="4" width="62" height="16" rx="6" fill="#2b2340"/><rect x="58" y="6" width="20" height="12" rx="4" fill="#111"/></svg>'), 6)
  const chestPad = put(world, h('div', { style: { width: '44px', height: '36px', borderRadius: '4px', background: '#fff59a', boxShadow: '0 3px 0 #e8d860, 0 6px 0 #d8c850' } }), 6)
  // 头顶便利贴：窜天猴 → U 老师 2 → 真·U 老师 → 真·真·U 老师
  const notes = [
    note(L('窜天猴', 'MOONIE')),
    note(h('span', {}, L('U 老师', 'Prof. U'), h('span', { style: { fontSize: '.55em', verticalAlign: 'sub' } }, '2'))),
    note(L('真·U 老师', 'REAL Prof. U')),
    note(L('真·真·U 老师', 'REAL REAL Prof. U')),
  ].map(n => put(world, n, 10))
  const torn = put(world, note(L('窜天猴', 'MOONIE')), 10)               // 撕下来飘走的那张
  const botNote = put(world, note(L('U 老师', 'Prof. U'), 30), 10)       // U 老师贴在小 402 脑门上的那张
  const glass = put(world, magnifier(), 13)
  const burst = put(world, burstStar(), 11)
  const puffs = [0, 1, 2].map(() => put(world, P.smoke(260), 12))
  const sparks = put(world, fireworkSparks(), 11)
  const RAIN = [L('U 老师', 'Prof. U'), '402', L('真·U 老师', 'REAL Prof. U'), L('U 老师 2', 'Prof. U 2'), L('真·真·U 老师', 'REAL REAL'), '402', L('U 老师', 'Prof. U'), L('真·U 老师', 'REAL Prof. U'), '402', L('U 老师 2', 'Prof. U 2')]
  const rain = RAIN.map(txt => put(world, note(txt, 26), 14))
  const lastNote = put(world, note(L('窜天猴', 'MOONIE'), 28), 15)       // 最后落到 U 老师头上
  const egg1 = put(ui, P.egg(L('真事：Arc 上的发射台出现过一枚叫 “United States Dollar Coin 2” 的币，和真 USDC 无关', 'True story: a token named "United States Dollar Coin 2" appeared on an Arc launchpad. Not the real USDC')), 19)
  const egg2 = put(ui, P.egg(L('地址：收钱用的号码，由密钥算出，40 位', 'Address: where you receive money. 40 characters, derived from a key')), 19)
  const egg3 = put(ui, P.egg(L('骗子会造首尾相同的地址（“地址投毒”）：要整串核对，常用地址存进通讯录', 'Scammers make look-alikes with the same start and end ("address poisoning"). Check every character; save addresses you use')), 19)
  const egg4 = put(ui, P.egg(L('还 0.001 + 手续费约 0.001（用 USDC 付）', 'Paid back 0.001 + a fee of about 0.001 (paid in USDC)')), 19)
  const card = put(ui, endCard(), 30)
  if (LOOK2) {
    for (const a of [u, bot, moonie]) a.el.style.filter = 'drop-shadow(0 0 2px rgba(255,255,255,.35)) drop-shadow(0 0 16px rgba(255,120,200,.22))'
    put(ui, h('div', { style: { position: 'absolute', inset: '0', background: 'radial-gradient(ellipse 75% 70% at 50% 45%, transparent 60%, rgba(5,3,15,.55) 100%)' } }), 18)   // 暗角
  }

  // ---- 关键时刻（全局秒）----
  const LAND = b1.gc(1, -.25), FALL0 = LAND - .9              // 窜天猴从发射架落下
  const RIP = b1.gc(1, .55), RENAME = b1.gc(1, .9)            // 撕掉“窜天猴”，贴上“U 老师 2”
  const SPIN = b1.gc(3, .1)
  const UIN = b1.gc(5, -.75), UIN_D = .8                      // U 老师进场
  const GRAB = b2.gc(0, .2), WRITE = b2.gc(0, .6), SLAP = b2.gc(0, 1.1)
  const UTURN1 = b2.gc(2, .15), MTURN = b2.gc(4, -.15), FRONT1 = b2.ge(7, .35)
  const HAND = b2.gc(6, .1), PEEK = b2.gc(7, -.25)
  const B1 = b3.ge(1), B2 = b3.ge(3), B3 = b4.ge(2)          // 三次爆炸
  const UTURN2 = b4.gc(0, .9), CHECK0 = b4.gc(1, .05), CHECK1 = b4.gm(1, .62)
  const SEND = b4.ge(1, -.15)
  const FRONT2 = b4.gc(3, -.35), CAP = b4.gm(3, .38)          // 最后一张便利贴落到 U 老师头上
  const END = end.t0
  const booms = [B1, B2, B3]

  // ---- 镜头：x、y 为画面中心对准的世界坐标，s 为放大倍数 ----
  const camKeys = [[0, { x: 930, y: 650, s: 1.32 }]]
  const move = (a, b, v) => { camKeys.push([a, { ...camKeys.at(-1)[1], e: undefined }], [b, v]) }
  move(FALL0 - .2, FALL0 + .3, { x: 1150, y: 600, s: 1.12 })        // 窜天猴落下
  move(b1.gc(3, -.2), b1.gc(3, .25), { x: 1260, y: 640, s: 1.38 })  // 升级了！
  move(b1.gc(4, -.2), b1.gc(4, .2), { x: 1080, y: 650, s: 1.25 })   // 差不多对上了
  move(UIN - .1, UIN + .6, { x: 960, y: 560, s: 1.02 })             // U 老师进场，拉成全景
  move(b2.gc(1, -.3), b2.gc(1, .2), { x: 950, y: 640, s: 1.12 })    // 三个“U 老师”同框
  move(UTURN1, UTURN1 + .5, { x: UPL.x, y: UPL.y - 30, s: 1.85 })   // 推近 U 老师背上的地址牌
  move(b2.gc(4, -.35), b2.gc(4, .05), { x: 950, y: 650, s: 1.12 })  // 拉回：窜天猴亮抄本
  move(PEEK, PEEK + .45, { x: MPL.x - 60, y: MPL.y - 40, s: 1.7 })      // 推近抄本，放大镜看中间
  move(b3.t0, b3.t0 + .4, { x: 1080, y: 580, s: 1.12 })             // 全景看爆炸
  move(b3.gc(4, -.2), b3.gc(4, .2), { x: 880, y: 650, s: 1.32 })    // 小 402 被熏黑
  move(b3.gc(5, -.2), b3.gc(5, .25), { x: 700, y: 660, s: 1.3 })    // U 老师喝茶
  move(b4.t0, b4.t0 + .4, { x: 720, y: 650, s: 1.25 })              // 小 402：您也转个身
  move(CHECK0 - .25, CHECK0 + .2, { x: UPL.x, y: UPL.y - 30, s: 1.85 }) // 推近，逐组亮绿勾
  move(SEND, SEND + .45, { x: 980, y: 560, s: 1.02 })               // 拉回全景看烟花
  move(b4.gc(3, -.2), b4.gc(3, .4), { x: 700, y: 660, s: 1.3 })     // 收到

  return t => {
    const c = K(camKeys, t), s = c.s, cx = clamp(c.x, 960 / s, 1920 - 960 / s), cy = clamp(c.y, 540 / s, 1080 - 540 / s)
    const quake = booms.reduce((m, b) => m + shake(t, b, 9, .5, 40), 0)
    world.style.transform = `scale(${s.toFixed(4)}) translate(${(960 / s - cx + quake).toFixed(2)}px,${(540 / s - cy).toFixed(2)}px)`
    if (LOOK2) far.style.transform = `translate(${(-(cx - 960) * .3 + quake * .3).toFixed(2)}px,${(-(cy - 540) * .3).toFixed(2)}px) scale(${(1 + (s - 1) * .35).toFixed(4)})`   // 远景移动得慢：视差

    // ---- U 老师 ----
    const ux = K([[0, { x: -320 }], [UIN, { x: -320 }], [UIN + UIN_D, { x: UX, e: easeOut }], [GRAB - .25, { x: UX }], [GRAB + .1, { x: 740, e: easeOut }], [SLAP + .25, { x: 740 }], [SLAP + .6, { x: UX, e: easeInOut }]], t).x
    const walking = (t > UIN && t < UIN + UIN_D) || (t > GRAB - .25 && t < GRAB + .1) || (t > SLAP + .25 && t < SLAP + .6)
    const uy = G - (walking ? Math.abs(Math.sin(t * 12)) * 16 : 0) - bump(t, FRONT2, .35) * 10
    const uBack = (t > UTURN1 && t < FRONT1) || (t > UTURN2 && t < FRONT2)
    let uMood = 'idle'
    if (t > b2.gc(0, -.1) && t < b2.ge(0)) uMood = 'explain'
    if (t > b3.gc(5) && t < b3.ge(5)) uMood = 'explain'
    if (t > UIN && t < UIN + .6) uMood = 'idle'
    if (uBack) uMood = 'back'
    const turnSq = [UTURN1, FRONT1, UTURN2, FRONT2].reduce((m, a) => m + bump(t, a - .12, .24), 0)
    u.update(t, { x: ux, y: uy, sx: 1 - turnSq * .7, r: shake(t, B3, 3, .6, 30) }, uMood)
    // 茶杯：拿在手里，背过身时看不见；第 18 句和结尾各喝一口
    const sip = bump(t, b3.gc(5, -.3), .7) + bump(t, b4.ge(3, .1), .7) + bump(t, b1.ge(5, .05), .6)
    pose(cup, { x: ux + 140 - sip * 40, y: uy - 150 - sip * 70, r: -sip * 25, o: uBack || t < UIN ? 0 : 1 }, 'c')
    steam.style.opacity = '.6'
    // 地址牌：转身时亮出来；第 12 句标出首尾两组；第 20 句逐组亮绿勾
    pose(uPlate, { x: ux, y: UPL.y, s: 1 - turnSq * .7, o: uBack ? 1 : 0 }, 'c')
    const ends = t > b2.gc(5, .1) && t < b2.gc(6)
    uPlate.querySelectorAll('.g').forEach((g, i) => {
      const on = t > CHECK0 + i * (CHECK1 - CHECK0) / 9
      g.style.background = on ? '#3ccf6e' : (ends && (i === 0 || i === 9) ? '#ffd23f' : 'transparent')
      g.style.color = on || (ends && (i === 0 || i === 9)) ? '#14121f' : '#fff'
    })

    // ---- 窜天猴 ----
    const fk = prog(t, FALL0, LAND - FALL0)
    let mx = lerp(PAD.x, MX, easeOut(fk)), my = lerp(PAD.y, G, easeIn(fk))
    const tremble = booms.reduce((m, b) => m + (t > b - 1.0 && t < b ? Math.sin(t * 60) * 6 : 0), 0)
    const blown = t > B3 + .3
    const mBack = t > MTURN && t < b3.t0 - .1
    const mSq = bump(t, MTURN - .1, .24) + bump(t, b3.t0 - .2, .24)
    const spin = bump(t, SPIN, .6)
    const hop = bump(t, b1.gc(1, .1), .35) * 30 + bump(t, b3.gc(0), .35) * 40 + bump(t, b4.gc(2, -.2), .4) * 30
    moonie.update(t, { x: mx + tremble, y: my - hop, sx: (1 - mSq * .7) * (1 - spin * 1.6), r: tremble * .5, o: t < FALL0 ? 0 : (blown ? 0 : 1) }, mBack ? 'back' : 'idle')
    pose(chestPad, { x: mx - 72, y: my - 70, r: -12, o: !mBack && !blown && t > FALL0 ? 1 : 0, s: 1 - spin * 1.6 }, 'c')
    pose(marker, { x: mx + 85, y: my - 120, r: -30, o: t > b2.gc(4, -.3) && t < b3.t0 ? 1 : 0 }, 'c')
    pose(mPlate, { x: mx, y: MPL.y - hop, s: 1 - mSq * .7, o: mBack ? 1 : 0 }, 'c')
    const midRed = t > b2.gc(7, -.05)
    mPlate.querySelectorAll('.g').forEach((g, i) => {
      const end = i === 0 || i === 9
      g.style.background = end && ends ? '#ffd23f' : (!end && midRed ? '#ff3b4f' : 'transparent')
      g.style.color = end && ends ? '#14121f' : (!end && midRed ? '#fff' : '#2b2340')
    })
    // 头顶便利贴：换名都在烟里完成
    const stage = t < RIP ? 0 : t < B1 + .45 ? 1 : t < B2 + .45 ? 2 : 3
    notes.forEach((n, i) => {
      const on = i === stage && !blown && t > FALL0 && !(i === 1 && t < RENAME)
      pose(n, { x: mx + 62 + tremble, y: my - hop - 262, r: 10, s: 1 + (i === 1 ? bump(t, RENAME, .3) * .25 : 0), o: on ? 1 : 0 }, 'c')
    })
    const tk = prog(t, RIP, 1.1)
    pose(torn, { x: MX + 62 + tk * 260, y: G - 262 - Math.sin(tk * Math.PI) * 80 + tk * 300, r: 10 + tk * 220, o: tk > 0 && tk < 1 ? 1 : 0 }, 'c')

    // ---- 爆炸：火光 + 烟（≤1.2 秒）；第三次炸成烟花，满天便利贴 ----
    let bk = -1, bb = 0
    booms.forEach(b => { if (t >= b && t < b + 1.3) { bk = t - b; bb = b } })
    pose(burst, { x: MX, y: G - 150, s: bk < 0 ? 0 : .3 + easeOut(clamp(bk / .25)) * (bb === B3 ? 1.5 : 1.1), o: bk < 0 ? 0 : 1 - clamp((bk - .15) / .25), r: bk * 40 }, 'c')
    puffs.forEach((pf, i) => {
      const k = bk < 0 ? 0 : clamp(bk / 1.2)
      pose(pf, { x: MX + (i - 1) * 90 * (.5 + k), y: G - 140 - i * 20 - k * 60, s: bk < 0 ? 0 : .7 + k * 1.1, o: bk < 0 ? 0 : (1 - k) * .95 }, 'c')
    })
    const sk = prog(t, B3, 1.4)
    pose(sparks, { x: MX, y: G - 330, s: .2 + easeOut(sk) * 1.4, o: sk > 0 && sk < 1 ? 1 - sk * sk : 0 }, 'c')
    rain.forEach((n, i) => {
      const a = B3 + .15 + (i % 5) * .1, k = prog(t, a, 1.8)
      const x0 = 160 + ((i * 397) % 1600)
      pose(n, { x: x0 + Math.sin(t * 2.2 + i) * 50, y: lerp(-80, 1180, k), r: Math.sin(t * 3 + i * 2) * 30, o: k > 0 && k < 1 ? 1 : 0 }, 'c')
    })
    const lk = easeOut(prog(t, B3 + .25, CAP - B3 - .25))
    pose(lastNote, { x: lerp(MX - 200, ux + 30, lk) + (1 - lk) * Math.sin(t * 3) * 60, y: lerp(-80, uy - 300, lk), r: lerp(40, -8, lk) + (1 - lk) * Math.sin(t * 4) * 20, o: t > B3 + .25 ? 1 : 0 }, 'c')

    // ---- 小 402 ----
    const bx = K([[0, { x: BX }], [PEEK - .35, { x: BX }], [PEEK, { x: 1060, e: easeOut }], [b3.t0 - .1, { x: 1060 }], [b3.t0 + .2, { x: BX, e: easeOut }]], t).x
    let hop2 = bump(t, b1.gc(0), .35) * 40 + bump(t, b1.gc(4, -.05), .3) * 30 + bump(t, b2.gc(5, -.05), .35) * 40 + bump(t, b2.gc(7, -.05), .35) * 50
    hop2 += bump(t, b4.gc(1, 1.2), .3) * 50 + bump(t, SEND, .35) * 40
    const bot_y = G - hop2
    const turnHead = t > b1.gc(5, .2) && t < b2.t0 ? Math.sin((t - b1.gc(5)) * 9) * 9 : 0
    let mood = 'happy'
    if (t > b1.gc(2, -.1)) mood = 'confused'
    if (t > b1.gc(4, -.1)) mood = 'happy'
    if (t > b1.gc(5)) mood = 'confused'
    if (t > b2.gc(2)) mood = 'idle'
    if (t > b2.gc(5, -.1)) mood = 'happy'
    if (t > b2.gc(7, -.1)) mood = 'crash'
    if (t > b3.t0) mood = 'idle'
    if (t > b3.gc(4, -.2)) mood = 'confused'
    if (t > b4.t0) mood = 'idle'
    if (t > b4.gc(1, 1)) mood = 'happy'
    let face = ''
    if (t > b1.gc(5, .3) && t < b2.gc(0, .3)) face = P.face.spiral()
    bot.overlay('face', 'botFace', face)
    bot.update(t, { x: bx, y: bot_y, r: turnHead + booms.reduce((m, b) => m + shake(t, b, 6, .5, 30), 0) }, mood)
    pose(soot, { x: bx + 45, y: bot_y - 135, o: t > B2 && t < b4.t0 + .2 ? .9 * (1 - prog(t, b4.t0 - .2, .4)) : 0 }, 'c')
    // 脑门上的“U 老师”：U 老师写好贴上，第 ④ 段开头掉下
    const nk = prog(t, GRAB, WRITE - GRAB + .1)
    const onHead = { x: bx + 4, y: bot_y - 232 }
    let np = { x: lerp(mx - 72, ux + 120, easeOut(nk)), y: lerp(my - 70, uy - 180, nk) }
    if (t > SLAP - .2) { const k = easeIn(prog(t, SLAP - .2, .2)); np = { x: lerp(ux + 120, onHead.x, k), y: lerp(uy - 180, onHead.y, k) } }
    const fallK = prog(t, b4.t0 - .2, .6)
    if (fallK > 0) np = { x: onHead.x - fallK * 40, y: onHead.y + fallK * 240 }
    pose(botNote, { ...np, r: -8 - fallK * 60, s: .9 + bump(t, SLAP, .25) * .3, o: t > GRAB && fallK < 1 ? 1 : 0 }, 'c')
    // 硬币：$0.999，还完 $0.997
    const cp = { x: bx - 128, y: bot_y - 170 + Math.sin(t * 3) * 4 }
    pose(coin, { ...cp, r: Math.sin(t * 5) * 5 + (t > b1.gc(4, .3) && t < b1.gc(5, .2) ? shake(t, b1.gc(4, .3), 10, 1, 30) : 0), s: 1 + bump(t, SEND + .1, .35) * .3, o: t > b4.gc(3, -.4) ? 1 - prog(t, b4.gc(3, -.4), .3) : 1 }, 'c')
    coin.querySelector('.amt').textContent = t > SEND + .15 ? '$0.997' : '$0.999'
    const pk = prog(t, SEND - .1, .45)
    pose(pay, { x: lerp(cp.x, ux + 40, pk), y: lerp(cp.y, uy - 200, pk) - Math.sin(pk * Math.PI) * 90, o: pk > 0 && pk < 1 ? 1 : 0 }, 'c')
    // 放大镜：U 老师递过去 → 看抄本中间 → 拿在手里 → 查 U 老师的地址牌
    let gp = { x: ux + 160, y: uy - 170, s: .8, r: -20, o: t > HAND - .2 && t < b4.ge(1, .3) ? 1 : 0 }
    const hk = easeOut(prog(t, HAND, .35))
    gp = { ...gp, x: lerp(gp.x, bx + 110, hk), y: lerp(gp.y, bot_y - 160, hk) }
    if (t > b2.gc(7, -.15)) { const k = easeOut(prog(t, b2.gc(7, -.15), .3)) * (1 - easeIn(prog(t, b3.t0 - .1, .3))); gp = { ...gp, x: lerp(gp.x, MPL.x - 10, k), y: lerp(gp.y, MPL.y - 10, k), s: lerp(.8, 1.25, k), r: lerp(-20, 0, k) } }
    if (t > b4.gc(0, .2)) { const k = easeOut(prog(t, b4.gc(0, .2), .3)); gp = { ...gp, x: lerp(gp.x, bx + 70, k), y: lerp(gp.y, bot_y - 250, k), r: 10 } }
    if (t > CHECK0 - .1 && t < SEND + .1) {
      const w = clamp((t - CHECK0) / (CHECK1 - CHECK0))
      const i = Math.min(9, Math.floor(w * 10)), col = i % 5, row = Math.floor(i / 5)
      gp = { ...gp, x: UPL.x - 136 + col * 68, y: UPL.y - 22 + row * 44, s: .9, r: 0 }
    }
    pose(glass, gp, 'c')

    // ---- 接触阴影（试验风格）：离地越高越小越淡 ----
    if (LOOK2) {
      const feet = [[ux, G - uy, 1.25, t > UIN - .2 ? 1 : 0], [bx, G - bot_y, 1.0, 1], [mx, G - (my - hop), .95, t < FALL0 || blown ? 0 : 1]]
      feet.forEach(([x, lift, w, on], i) => pose(shadows[i], { x, y: G + 4, s: w * (1 - clamp(lift / 400) * .6), o: on * (1 - clamp(lift / 500) * .7) }, 'c'))
    }

    // ---- 屏幕层 ----
    show(egg1, t, b1.gc(3, .2), b1.ge(4, .3), { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    show(egg2, t, b2.gc(3, .1), b2.ge(3, .3), { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    show(egg3, t, b2.gc(7, .1), b3.gc(1, -.2), { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    show(egg4, t, SEND + .1, b4.gc(3, .2), { anim: 'fade', base: { x: 1880, y: 62 }, anchor: 'tr' })
    card.style.opacity = prog(t, END - .1, .6).toFixed(3)
    card.style.visibility = t > END - .1 ? 'visible' : 'hidden'
  }
}

/** 便利贴：黄纸 + 马克笔字 */
function note(text, fs = 34) {
  return h('div', { style: { padding: '10px 16px 12px', background: '#fff59a', borderRadius: '4px', boxShadow: '0 6px 10px rgba(0,0,0,.35)', font: `800 ${fs}px var(--cn)`, color: '#2b2340', whiteSpace: 'nowrap' } }, text)
}
/** 地址牌：两行各 5 组；fake 为窜天猴用马克笔抄在纸板上的 */
function plate(groups, fake) {
  const row = gs => h('div', { style: { display: 'flex', gap: '6px', justifyContent: 'center' } },
    ...gs.map(g => h('span.g', { style: { padding: '1px 5px', borderRadius: '6px', minWidth: '62px', textAlign: 'center' } }, g)))
  return h('div', {
    style: fake
      ? { padding: '10px 12px', background: '#d9b27c', border: '3px dashed #8a5a34', borderRadius: '6px', font: '700 26px "Marker Felt", "Comic Sans MS", sans-serif', color: '#2b2340', transform: 'rotate(-2deg)' }
      : { padding: '10px 12px', background: '#14121f', border: '4px solid #9cc8ff', borderRadius: '12px', font: '700 26px Menlo, monospace', color: '#fff', boxShadow: '0 0 18px rgba(156,200,255,.5)' },
  }, row(groups.slice(0, 5)), h('div', { style: { height: '6px' } }), row(groups.slice(5)))
}
/** 放大镜（第 2 集同款） */
function magnifier() {
  return frag('<svg width="120" height="150" viewBox="-60 -60 120 150"><line x1="26" y1="30" x2="52" y2="82" stroke="#7a4a26" stroke-width="14" stroke-linecap="round"/><circle r="44" fill="rgba(200,230,255,.18)" stroke="#c9a24a" stroke-width="9"/><path d="M-24 -18 q8 -14 22 -16" stroke="#fff" stroke-width="5" fill="none" opacity=".7" stroke-linecap="round"/></svg>')
}
/** 爆炸火光 */
function burstStar() {
  let pts = ''
  for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, r = i % 2 ? 70 : 160; pts += `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)} ` }
  return frag(`<svg width="340" height="340" viewBox="-170 -170 340 340"><polygon points="${pts}" fill="#ffb02e"/><circle r="70" fill="#fff3b0"/></svg>`)
}
/** 烟花：四面散开的光点（不是箭头、不是曲线图） */
function fireworkSparks() {
  let s = ''
  for (let i = 0; i < 18; i++) {
    const a = i * Math.PI / 9, c = ['#ffd23f', '#ff4fa3', '#7fe8ff'][i % 3]
    s += `<circle cx="${(Math.cos(a) * 150).toFixed(1)}" cy="${(Math.sin(a) * 150).toFixed(1)}" r="9" fill="${c}"/><circle cx="${(Math.cos(a) * 95).toFixed(1)}" cy="${(Math.sin(a) * 95).toFixed(1)}" r="6" fill="${c}" opacity=".7"/>`
  }
  return frag(`<svg width="360" height="360" viewBox="-180 -180 360 360">${s}</svg>`)
}
/** 发射架：钢架塔 + 两枚待发的小火箭 */
function gantry() {
  let lat = ''
  for (let y = 300; y < G; y += 60) lat += `<path d="M1640 ${y} L1760 ${y + 60} M1760 ${y} L1640 ${y + 60}" stroke="#4a5280" stroke-width="5"/>`
  const rocket = (x, sc) => `<g transform="translate(${x} ${G}) scale(${sc})"><path d="M0 -150 Q30 -110 28 -30 H-28 Q-30 -110 0 -150Z" fill="#cfd6ef"/><path d="M0 -150 Q16 -134 22 -112 H-22 Q-16 -134 0 -150Z" fill="#ff4f6d"/><path d="M-28 -50 L-44 -10 L-26 -14Z M28 -50 L44 -10 L26 -14Z" fill="#ffd23f"/><rect x="-36" y="-30" width="72" height="30" fill="#3a3f5e"/></g>`
  return frag(`<svg width="1920" height="1080" viewBox="0 0 1920 1080" style="left:0;top:0">
  <rect x="1630" y="290" width="12" height="${G - 290}" fill="#5a6290"/><rect x="1758" y="290" width="12" height="${G - 290}" fill="#5a6290"/>${lat}
  <rect x="1610" y="280" width="180" height="20" rx="6" fill="#6a72a0"/><rect x="1580" y="${G - 24}" width="240" height="24" rx="6" fill="#3a3f5e"/>
  <circle cx="1700" cy="268" r="9" fill="#ff4f6d" style="filter:drop-shadow(0 0 10px #ff4f6d)"/>
  ${rocket(150, 1)}${rocket(260, .8)}${rocket(1860, .9)}</svg>`)
}
/** 硬币：蓝色美元币 + 金额 */
function coinLabeled() {
  return h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' } }, P.coin(80),
    h('div.amt', { style: { font: '900 36px var(--num)', color: '#ffd23f', textShadow: '0 2px 6px #000, 0 0 3px #000' } }, '$0.999'))
}

/** 片尾：署名、非官方声明、音乐与声音致谢 */
function endCard() {
  return h('div', { style: { position: 'absolute', inset: '0', background: 'radial-gradient(900px 600px at 50% 30%, #2a2050, #0d0b1a)', display: 'flex', alignItems: 'center', justifyContent: 'center' } },
    h('div', { style: { width: '1500px', textAlign: 'center', color: '#fff' } },
      h('div', { style: { font: '900 92px var(--cn)', letterSpacing: '4px' } }, L('下课以后', 'After Class')),
      h('div', { style: { font: '700 40px var(--num)', color: '#ffd23f', margin: '6px 0 34px' } }, L('After Class · 第 4 集《这次一定——》', 'Ep. 4 "New Name, Who Dis?"')),
      h('div', { style: { font: '600 34px/1.7 var(--cn)', color: 'rgba(255,255,255,.85)' } },
        h('div', {}, L('作者个人原创 · 非官方 · 与 Circle 无关联', 'Original work by the author · Unofficial · Not affiliated with Circle')),
        h('div', {}, 'Author: Captain@mycndota'),
        h('div', { style: { fontSize: '28px', color: 'rgba(255,255,255,.6)' } }, 'Music: "Lobby Time" by Kevin MacLeod (incompetech.com) · CC BY 4.0'),
        h('div', { style: { fontSize: '28px', color: 'rgba(255,255,255,.6)' } }, L('配音：AI 复刻音色，声音样本来自 AISHELL-3（Apache-2.0）', 'Voices: AI voice cloning from AISHELL-3 samples (Apache-2.0)')),
        h('div', { style: { fontSize: '26px', color: 'rgba(255,255,255,.45)', marginTop: '18px' } }, L('故事发生在作者网站上的“不夜城”，城里的灯跟着 Arc 链上的真实交易亮', "Set in Night City, the author's website, where the lights follow real transactions on the Arc chain")))))
}
