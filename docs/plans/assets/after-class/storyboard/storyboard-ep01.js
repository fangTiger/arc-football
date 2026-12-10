// 第 1 集《到！》分镜草图（依据 after-class-ep01-v4.md）
// 每格 640×360，角色用定稿 SVG，道具用简单形状 / emoji 示意

const E = (s, fs = 30, extra = '') => `<span style="font-size:${fs}px;line-height:1;${extra}">${s}</span>`
const box = (l, t, w, h, inner, st = '') => `<div style="position:absolute;left:${l}px;top:${t}px;width:${w}px;height:${h}px;z-index:4;${st}">${inner}</div>`
const big = (l, t, text, fs = 40, color = '#fff', extra = '') => `<div style="position:absolute;left:${l}px;top:${t}px;z-index:6;font:900 ${fs}px/1 Avenir Next,PingFang SC,sans-serif;color:${color};${extra}">${text}</div>`

// 价签：两个大按钮
const priceBoard = (l, t, s = 1) => box(l, t, 150 * s, 70 * s, `
  <div style="display:flex;flex-direction:column;gap:${6 * s}px;transform-origin:0 0">
   <div style="background:#ffd23f;color:#2b2340;border-radius:${10 * s}px;padding:${5 * s}px ${8 * s}px;font:800 ${14 * s}px PingFang SC">整块 $1.00 <span style="opacity:.6;font-size:${11 * s}px">Whole</span></div>
   <div style="background:#ff5d8a;color:#fff;border-radius:${10 * s}px;padding:${5 * s}px ${8 * s}px;font:800 ${14 * s}px PingFang SC">每口 $0.006 <span style="opacity:.7;font-size:${11 * s}px">Per bite</span></div>
  </div>`)
// 胸牌号码区（botSVG 号码牌 x94 y248 w72 h30）
const BADGE = [36.2, 78.8, 27.7, 8.8]
const badgeOv = (inner, bg = '#fff') => { const [l, t, w, h] = BADGE; return ov(l, t, w, h, inner, `background:${bg};border-radius:8px;font:800 12px PingFang SC;color:#c23`) }
// 屏幕上的电量、星星眼、螺旋
const battery = (area) => screen(area, `<div style="width:46%;height:34%;border:3px solid #5ef0e0;border-radius:4px;position:relative"><div style="position:absolute;left:2px;top:2px;bottom:2px;width:12%;background:#ff3b4f"></div></div>`)
const starEyes = (area) => screen(area, E('⭐ ⭐', 22))
const spiralEyes = (area, fs = 22) => screen(area, `<span style="color:#7dff9b;font-size:${fs}px">@ @</span>`)
const vendBlink = (area) => screen(area, `<span style="color:#7dff9b;font:900 20px Menlo">— ‿ —</span>`)
// 报错弹窗
const errWin = (l, t, zh, en) => box(l, t, 190, 70, `<div style="background:#eceff4;border:1px solid #999;border-radius:6px;box-shadow:0 4px 12px #0006;font:12px PingFang SC;color:#222"><div style="background:#c9ced8;padding:3px 8px;border-radius:6px 6px 0 0;font-weight:700">⚠️ 错误</div><div style="padding:8px">${zh}<br><i style="color:#557">${en}</i></div></div>`)
// 卷轴
const scroll = (l, t, w) => box(l, t, w, 34, `<div style="height:100%;background:linear-gradient(#f3e3b5,#dcc68a);border-radius:17px;box-shadow:0 3px 6px #0005;display:flex;align-items:center;padding-left:12px;font:700 12px PingFang SC;color:#6b5320">1997 · 网络规矩大全 ……………………………………………</div>`)
// 数字小人
const numGuy = (l, t, n, label, color, extra = '') => box(l, t, 74, 96, `<div style="text-align:center;${extra}"><div style="margin:0 auto;width:62px;height:62px;border-radius:18px;background:${color};color:#fff;font:900 22px Avenir Next;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 0 #0003">${n}</div><div style="margin-top:4px;background:#fff;border-radius:6px;font:700 11px PingFang SC;color:#333;padding:2px 3px">${label}</div></div>`)
const bench = (l, t, w) => box(l, t, w, 14, `<div style="height:10px;background:#7a5a36;border-radius:4px"></div>`)
// 门
const door = (l, t) => box(l, t, 120, 190, `<div style="height:100%;background:#3b4570;border:6px solid #5a6aa8;border-radius:10px 10px 0 0;position:relative"><div style="position:absolute;top:14px;left:10px;right:10px;background:#10152e;border-radius:8px;padding:6px;text-align:center;color:#ff3b4f;font:900 22px Avenir Next;text-shadow:0 0 8px #ff3b4f">402<div style="font:700 11px PingFang SC;color:#ffd">先给钱 · Pay first</div></div><div style="position:absolute;right:12px;top:100px;width:8px;height:22px;background:#111;border-radius:3px"></div></div>`)
// 人形剪影
const person = (l, t) => box(l, t, 70, 150, `<svg viewBox="0 0 70 150" width="70" height="150"><circle cx="35" cy="22" r="18" fill="#8a93b8"/><rect x="12" y="44" width="46" height="70" rx="18" fill="#8a93b8"/><rect x="16" y="108" width="14" height="40" rx="7" fill="#7a83a8"/><rect x="40" y="108" width="14" height="40" rx="7" fill="#7a83a8"/></svg>`)
// 小票
const receipt = (l, t, h, zh, en) => box(l, t, 150, h, `<div style="height:100%;background:repeating-linear-gradient(#fff 0 18px,#f1f1f1 18px 19px);box-shadow:0 3px 10px #0006;padding:10px;font:700 13px Menlo,PingFang SC;color:#222;clip-path:polygon(0 0,100% 0,100% 97%,92% 100%,84% 97%,76% 100%,68% 97%,60% 100%,52% 97%,44% 100%,36% 97%,28% 100%,20% 97%,12% 100%,4% 97%,0 100%)">${zh}<br><br><span style="color:#557;font-size:11px">${en}</span></div>`)
// 便签牌
const sign = (l, t, zh, en) => box(l, t, 170, 80, `<div style="background:#fff59a;border-radius:6px;transform:rotate(-4deg);padding:10px;text-align:center;font:900 20px PingFang SC;color:#2b2340;box-shadow:0 4px 10px #0005">${zh}<div style="font:700 12px Avenir Next;color:#666">${en}</div></div>`)

const P = []

P.push(panel(1, 'alley',
  charBox(botSVG(260), { x: 50, y: 150 }) + big(410, 60, '哈——', 30, '#cfe') + big(160, 250, '✨', 34) +
  nameCard('小 402 · AI 跑腿机器人', '会自己掏钱的那种（它自己还不知道）', 'left:3%;top:6%'),
  { act: '胸牌 #402 大特写，小 402 对着胸牌哈气、擦亮、臭美', zh: '【名牌】小 402 · AI 跑腿机器人｜会自己掏钱的那种（它自己还不知道）', en: "402 · AI errand bot | The kind that pays for stuff. (It doesn't know that yet.)", sfx: '哈气；擦玻璃吱吱；高光叮' }))

P.push(panel(2, 'alley',
  charBox(vendSVG(190), { x: 62, y: 93, overlays: red402(VEND_FACE, 34) }) + charBox(botSVG(110), { x: 41, y: 86, rot: -8 }) +
  big(222, 175, '💥', 26) + bubble(14, 12, '到！', { fs: 24 }) + bubble(70, 8, '不是叫你。<br><i style="font-weight:500;font-size:12px">Not you.</i>', { tail: 'left' }) +
  nameCard('贩卖机 · 死脑筋售货机', '规定里没写的，一律不办 <span style="opacity:.55">[智能合约]</span>', 'right:3%;bottom:5%'),
  { act: '小 402 往后一靠欣赏自己，屁股压到“每口”按钮；屏幕跳出 402，它吓得弹起来立正敬礼', zh: '402：到！　贩卖机（平）：不是叫你。', en: '402: Here!　Vendo (flat): Not you.', sfx: '按钮咔；提示嘟；敬礼啪' }))

P.push(panel(3, `background:#1f2a26`,
  box(80, 60, 480, 230, `<div style="height:100%;border:10px solid #7a5a36;border-radius:10px;background:#24332d;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Chalkboard SE,Marker Felt,PingFang SC;color:#f2efe6"><div style="font-size:20px;opacity:.8">下课以后 · 第 1 集</div><div style="font-size:64px;margin-top:6px">《到！》</div><div style="font-size:18px;opacity:.7">After Class · Ep.1 "Here!"</div></div>`) +
  big(470, 200, '<div style="border:4px solid #e23c3c;color:#e23c3c;border-radius:8px;padding:4px 8px;transform:rotate(-14deg)">402</div>', 30),
  { act: '片头：小 402 抢着写片名“到！”，贩卖机在旁边“咚”地盖一个 402 红章', sfx: '粉笔沙沙；盖章咚' }))

P.push(panel(4, 'alley',
  charBox(botSVG(150), { x: 50, y: 93, overlays: battery(BOT_FACE) }) + big(330, 150, '🎵 咕噜～', 20, '#ffd23f') +
  big(380, 60, '饿得只剩 3% 电', 26, '#fff', 'background:#ff3b4f;padding:6px 10px;border-radius:8px;transform:rotate(3deg)') + big(390, 100, '3% battery. 100% hungry.', 14, '#fdd'),
  { act: '小 402 捂肚子，肚子叫声是一段电子小调', zh: '【字】饿得只剩 3% 电', en: '3% battery. 100% hungry.', sfx: '8-bit 咕噜旋律' }))

P.push(panel(5, 'alley',
  charBox(vendSVG(210), { x: 55, y: 93, overlays: red402(VEND_FACE, 36) + ov(30, 45, 30, 20, E('🍕', 34)) }) + priceBoard(450, 120) +
  charBox(botSVG(100), { x: 24, y: 95 }) + bubble(4, 18, '到！ 到！！<br><b style="font-size:26px">到——！！！</b>', { fs: 16 }) +
  big(20, 330, '<span style="opacity:.5">[0.006：真实的机器付款中位数，2026-11 实测]</span>', 10, '#ccd'),
  { act: '小 402 不给钱直接拍“每口”；贩卖机报 402，它敬礼喊到；来回三次，一次比一次响，最后踮脚破音', zh: '贩卖机：402。402：到！×3（破音）', en: 'Vendo: 402. 402: Here! HERE!! HEEERE!!!', sfx: '每喊一次音调升半个音阶' }))

P.push(panel(6, 'alley',
  charBox(botSVG(95, 'confused'), { x: 22, y: 95 }) + charBox(coinSVG(185, 'explain'), { x: 66, y: 95, overlays: ov(-6, 52, 20, 14, E('☕', 30)) }) +
  bubble(52, 5, '它不是在点你名。<br>402 就是机器在说：<b>先给钱。</b>', { fs: 14, tail: 'right' }) +
  nameCard('U 老师 · 数字版一美元', '城里唯一的正常人 <span style="opacity:.55">[USDC]</span>', 'right:3%;bottom:5%'),
  { act: 'U 老师端茶进来，一脸“又来了”，低头看着喘气的小 402', zh: 'U：它不是在点你名。402 就是机器在说：先给钱。', en: 'U: It\'s not calling your name. 402 is robot for "Pay first."', sfx: '喝茶嘶溜' }))

P.push(panel(7, 'alley',
  charBox(botSVG(170, 'crash'), { x: 42, y: 96, overlays: ov(24, 66, 52, 22, '<div style="background:#fff3c4;border:2px dashed #c23;border-radius:6px;padding:3px 8px;font:900 14px PingFang SC;color:#c23;transform:rotate(-7deg);text-align:center">账单 BILL<br>$402</div>') }) +
  errWin(400, 40, '“402” 已停止工作', '402 has stopped working') +
  bubble(56, 62, '我的名字……是张账单？<br><i style="font-weight:500;font-size:12px">My NAME… is a bill?</i>', { fs: 14 }),
  { act: '胸牌上的 #402 变成一张账单；小 402 眼睛转圈、身子一歪冒烟，头顶弹出电脑报错窗口', zh: '402 气泡：我的名字……是张账单？【弹窗】“402”已停止工作', en: 'My NAME… is a bill? / "402 has stopped working"', sfx: '收银机叮；报错噔；长音哔——下滑' }))

P.push(panel(8, 'alley',
  charBox(botSVG(100, 'crash'), { x: 22, y: 95 }) + charBox(coinSVG(150, 'surprised'), { x: 44, y: 95, overlays: ov(80, 40, 30, 20, E('📒💨', 26)) }) +
  charBox(vendSVG(190), { x: 79, y: 93 }) + bubble(60, 6, '规定里没写安慰。<br><i style="font-weight:500;font-size:12px">Rules don\'t say "comfort."</i>', { tail: 'right' }),
  { act: 'U 老师拿作业本给冒烟的小 402 扇风，回头瞪贩卖机；贩卖机像办事窗口一样一动不动', zh: '贩卖机：规定里没写安慰。', en: 'Vendo: Rules don\'t say "comfort."', sfx: '扇风噗噗；窗口盖章咚' }))

P.push(panel(9, 'alley',
  charBox(botSVG(105, 'crash'), { x: 30, y: 95 }) + charBox(btcSVG(175), { x: 60, y: 96 }) + big(205, 150, '🔥', 30) +
  bubble(62, 4, '孩子别哭，你这名字有来头。', { tail: 'right', fs: 14 }) +
  nameCard('橙叔 · 比特币大爷', '自称啥都见过', 'right:3%;bottom:5%'),
  { act: '橙叔拄拐进来，在冒烟的小 402 旁坐下，把手伸到烟上烤火，一脸享受', zh: '橙叔：孩子别哭，你这名字有来头。', en: "Uncle B: Don't cry, kid. That name's got history.", sfx: '篝火噼啪' }))

P.push(panel(10, 'alley',
  charBox(btcSVG(160), { x: 18, y: 95 }) + scroll(150, 250, 470) + big(590, 210, '🗑️💥', 26) +
  bubble(30, 6, '早年间，网站不会说话，只会报号。', { fs: 14 }) + big(20, 336, '<span style="opacity:.5">[RFC 2068]</span>', 10, '#ccd'),
  { act: '橙叔一抖卷轴“1997 · 网络规矩大全”，卷轴收不住滚过整条街，远处撞翻垃圾桶', zh: '橙叔：早年间，网站不会说话，只会报号。', en: "Uncle B: Back in the day, websites couldn't talk. They just yelled numbers.", sfx: '卷轴哗啦啦；远处垃圾桶哐当' }))

P.push(panel(11, 'alley',
  charBox(coinSVG(160), { x: 30, y: 95 }) + charBox(btcSVG(170), { x: 70, y: 96 }) +
  bubble(8, 6, '1997 年？您在场？', { fs: 15 }) + bubble(56, 6, '那当然！……<br><span style="font-size:12px">听人说的。</span>', { fs: 15, tail: 'right' }) + big(300, 300, '🦗', 22),
  { act: 'U 老师推眼镜眯眼；橙叔挺胸，又泄气', zh: 'U：1997 年？您在场？　橙叔：那当然！……听人说的。', en: "U: You were there in '97?　Uncle B: Course I was! …I heard about it.", sfx: '一声蟋蟀叫' }))

P.push(panel(12, 'flash',
  bench(60, 250, 520) + numGuy(80, 150, '200', '好嘞 OK!', '#3ccf6e', 'transform:translate(-30px,-40px) rotate(-12deg)') + big(40, 70, '🚪', 54) +
  box(270, 210, 70, 40, `<div style="height:40px;border:3px dashed #7a5a36;border-radius:8px;color:#7a5a36;font:700 11px PingFang SC;text-align:center;padding-top:10px">（空）</div>`) +
  big(266, 160, '<div style="background:#fff;border-radius:6px;padding:2px 6px;font-size:11px;color:#333">404 找不着</div>', 11) +
  numGuy(440, 154, '402', '先给钱（暂时用不上）', '#8a8f9e') + big(430, 130, '🕸️', 34) + big(500, 186, '🕸️', 24) +
  box(530, 40, 80, 70, `<div style="background:#fff;border-radius:6px;text-align:center;font:900 20px Avenir Next;color:#c23;padding:6px;box-shadow:0 2px 4px #0004">1997<br><span style="font-size:14px;color:#555">→ 2025</span></div>`) +
  big(170, 20, '叫号：200！… 404！…', 18, '#5a4320'),
  { act: '泛黄的回忆：候诊室三个号码同时动作。200 蹦进门；404 的椅子是空的；402 一直坐着，日历哗哗翻到 2025，身上结满蜘蛛网', zh: '橙叔画外：就它，坐了 28 年冷板凳。', en: 'Uncle B (V.O.): That one sat on the bench for 28 years.', sfx: '叫号叮咚；日历越翻越快' }))

P.push(panel(13, 'door',
  door(260, 70) + charBox(botSVG(80), { x: 36, y: 74, overlays: ov(70, 60, 30, 20, E('🪙', 18)) }) + person(470, 120) + big(445, 150, '👛', 26) + big(500, 100, '？', 26, '#ffd') +
  bubble(4, 6, '后来派了活：<br>机器看见 402，自己就掏钱。', { fs: 14 }) + big(20, 336, '<span style="opacity:.5">[x402]</span>', 10, '#ccd'),
  { act: '一扇门亮着“402 先给钱”，一个小机器人自己投币，门开了；后面的人刚掏出钱包，愣住，耸耸肩揣回去', zh: '橙叔画外：后来派了活：机器看见 402，自己就掏钱。', en: 'Uncle B (V.O.): Then it got a job: robots see 402, robots pay.', sfx: '投币叮；开门叮咚' }))

P.push(panel(14, 'alley',
  charBox(botSVG(115), { x: 40, y: 60, overlays: starEyes(BOT_FACE) }) + big(180, 20, '😇🎶', 30) +
  charBox(coinSVG(150, 'idle'), { x: 76, y: 96, overlays: ov(-8, 52, 20, 14, E('☕', 26)) }) +
  bubble(4, 66, '我……有工作了？', { fs: 15 }) + bubble(54, 8, '这本来就是你的工作。<br><i style="font-weight:500;font-size:12px">That\'s literally your job.</i>', { tail: 'right' }),
  { act: '小 402 星星眼浮在半空，天使合唱；U 老师面无表情喝茶一句话，合唱戛然而止，小 402“咚”地掉回地上', zh: '402：我……有工作了？　U：这本来就是你的工作。', en: '402: I… have a JOB?　U: That\'s literally your job.', sfx: '天使合唱 → 唱片划针吱 → 落地咚' }))

P.push(panel(15, 'alley',
  charBox(vendSVG(200), { x: 66, y: 93, overlays: red402(VEND_FACE, 34) }) + priceBoard(40, 60, 1.2) +
  charBox(botSVG(110), { x: 38, y: 95, overlays: ov(78, 62, 30, 20, E('🪙', 20)) }) + big(250, 130, '😱 / 😍', 26) +
  bubble(4, 62, '到——（硬憋回去）', { fs: 14 }) + big(170, 290, '😏', 22),
  { act: '小 402 看到整块 $1.00 吓一跳，看到每口 $0.006 两眼放光；贩卖机报 402，它张嘴要喊“到”硬憋回去，改成投币，冲镜头挑眉', zh: '贩卖机：402。　402：到——（憋回去）〔投币〕', en: 'Vendo: 402.　402: He— (swallows it) *clink*', sfx: '投币叮' }))

P.push(panel(16, 'alley',
  charBox(btcSVG(175), { x: 42, y: 96, overlays: stamp(40, 40, 44) }) + big(150, 150, '🧽', 30) +
  charBox(zapSVG(140), { x: 84, y: 94 }) + big(600, 220, '💨', 30) +
  bubble(56, 4, '叮！盖章，算数！<br><i style="font-weight:500;font-size:12px">Ding! No backsies!</i>', { tail: 'right' }) +
  big(20, 20, '盖了章就算数，改不了', 18, '#fff', 'background:#3ccf6e;padding:5px 9px;border-radius:8px') + big(22, 52, 'Stamped means done. No undo.', 12, '#cfe') +
  nameCard('闪电 · 快递小哥', '盖章比你说话还——', 'right:3%;bottom:5%;clip-path:inset(0 22% 0 0)'),
  { act: '闪电冲进来，名牌被它带的风截断；章没盖在机器上，盖在了橙叔脑门；橙叔用袖子、口水、橡皮擦都擦不掉', zh: '闪电：叮！盖章，算数！　橙叔：我还没——', en: "Zap: Ding! No backsies!　Uncle B: I wasn't even—", sfx: '风声 → 叮 → 啪；擦三下吱吱吱' }))

P.push(panel(17, 'alley',
  charBox(btcSVG(170), { x: 32, y: 96, overlays: stamp(25, 35, 30) + stamp(50, 30, 34, 8) + stamp(38, 55, 28, -20) + stamp(60, 55, 30, 14) + stamp(30, 70, 26) + stamp(55, 72, 28, -6) }) +
  big(400, 40, '167', 80, '#ffd23f', 'font-family:Menlo') + big(400, 130, '🍕 × 167', 22) +
  charBox(coinSVG(120), { x: 85, y: 96, overlays: ov(-10, 40, 40, 30, `<div style="background:#fff;padding:4px;border-radius:4px">${stamp(0, 0, 18).replace('position:absolute;', 'position:relative;')}</div>`) }) +
  big(470, 200, '全对 / A+', 14, '#3ccf6e'),
  { act: '快剪：投币 → 402 → 投币 → 章 → 一口，越来越快，计数器跳到 167；橙叔从躲闪到干脆把脸伸过去当印台；U 老师的作业也被盖满“全对”', zh: '【计数器】1 → 167【作业本】全对', en: '【homework】A+', sfx: '越来越快的叮叮叮，音乐加速' }))

P.push(panel(18, 'alley',
  charBox(botSVG(140, 'confused'), { x: 35, y: 96 }) + receipt(330, 30, 300, '共付 $1.002<br>买整块只要 $1.00', 'You paid $1.002<br>Whole slice: $1.00') +
  big(30, 20, '吃的不是披萨，是寂寞', 18, '#fff', 'background:#2b2340cc;padding:5px 9px;border-radius:8px') + big(32, 54, 'Math: 1. Robot: 0.', 13, '#cfe'),
  { act: '小 402 满足地拍拍肚子，看清长长的小票，表情僵住', zh: '小票：共付 $1.002｜买整块只要 $1.00【字】吃的不是披萨，是寂寞', en: 'You paid $1.002 | Whole slice: $1.00 — Math: 1. Robot: 0.', sfx: '打印小票滋滋滋；音乐急停' }))

P.push(panel(19, 'alley',
  charBox(botSVG(120), { x: 30, y: 95, overlays: ov(78, 60, 30, 20, E('🤲', 24)) }) + charBox(vendSVG(200), { x: 70, y: 93 }) +
  bubble(52, 4, '找零 $0.002。<br>规定里没写找零。', { tail: 'right' }),
  { act: '小 402 摊开小手要找零，贩卖机面无表情', zh: '贩卖机：找零 $0.002。规定里没写找零。', en: 'Vendo: Change: $0.002. Rules don\'t say "give change."', sfx: '平板的嘀' }))

P.push(panel(20, `background:linear-gradient(#e8a25a,#b8603a 70%,#6a3a2a 70.5%,#5a3022)`,
  charBox(botSVG(140), { x: 22, y: 96, overlays: red402(BOT_FACE, 26) }) + charBox(vendSVG(210), { x: 78, y: 94 }) +
  big(290, 270, '🍕', 22, '', 'filter:grayscale(.3)') + big(250, 280, '～ ～', 16, '#f4d9b0') + big(270, 40, '🌵', 36),
  { act: '西部片对决：小 402 冒烟……烟停了，眯眼，屏幕“咔”地变成大红 402，抬手一指；一粒披萨渣当风滚草滚过中间', zh: '（无台词）', en: '(no dialogue)', sfx: '西部片口哨；风声' }))

P.push(panel(21, 'night',
  charBox(vendSVG(330), { x: 50, y: 135, overlays: vendBlink(VEND_FACE) }) +
  bubble(64, 10, '……到？', { fs: 30 }) + big(420, 90, '<i style="font-size:16px;color:#bcd">…Here?</i>', 16),
  { act: '贩卖机屏幕特写，停顿一拍，平眼眨了一下 —— 全片最大笑点', zh: '贩卖机：……到？', en: 'Vendo: …Here?', sfx: '静默，一声孤零零的哔' }))

P.push(panel(22, 'alley',
  charBox(vendSVG(200), { x: 66, y: 93, overlays: spiralEyes(VEND_FACE) + smoke(60, -8) }) +
  charBox(botSVG(140, 'happy'), { x: 26, y: 96 }) + big(370, 290, '🪙', 24) + charBox(btcSVG(110, ''), { x: 92, y: 98, overlays: stamp(40, 40, 22) }) +
  bubble(40, 4, '找零……规定里没写。<br>见了 402 掏钱……规定里写了。', { tail: 'right', fs: 13 }),
  { act: '贩卖机屏幕闪过“402 → 掏钱”的门图案，“咯”地吐出 0.002，然后螺旋眼冒烟；小 402 高高举起硬币；闪电又一个章盖在橙叔脸上', zh: '贩卖机：找零……规定里没写。见了 402 掏钱……规定里写了。　闪电：叮！盖章，算数！', en: 'Vendo: Giving change… not in the rules. Paying a 402… is.', sfx: '吐币叮当；短路滋啦' }))

P.push(panel(23, 'alley',
  charBox(btcSVG(240), { x: 50, y: 110, overlays: stamp(28, 30, 34) + stamp(62, 30, 34, 8) + stamp(46, 50, 30) + stamp(20, 55, 28) + stamp(72, 52, 28) + ov(36, 58, 28, 12, `<div style="background:#3ccf6e;color:#fff;border-radius:12px;padding:2px 14px;font:900 22px sans-serif;transform:rotate(-4deg)">✓</div>`) }) +
  bubble(4, 8, '想当年，转一笔账要等——<br><b>唔唔！</b>', { fs: 14 }),
  { act: '橙叔满脸是章，深吸一口气准备讲古，刚开口一个章正盖在嘴上', zh: '橙叔：想当年，转一笔账要等——〔章盖嘴〕唔唔！', en: 'Uncle B: Back in my day, sending money took— Mmph!', sfx: '盖章啪' }))

P.push(panel(24, `background:#1f2a26`,
  big(0, 90, '<div style="width:640px;text-align:center">下课以后 · After Class</div>', 34, '#f2efe6') +
  big(0, 150, '<div style="width:640px;text-align:center;opacity:.7">作者个人原创 · 非官方 · 与 Circle 无关联</div>', 14, '#f2efe6') +
  big(0, 190, '<div style="width:640px;text-align:center;opacity:.55">故事发生在作者网站上的“不夜城”，城里的灯跟着 Arc 链上的真实交易亮</div>', 12, '#f2efe6') +
  big(0, 250, '<div style="width:640px;text-align:center">这条巷子真的开着 → 不夜城 · 售货机巷</div>', 16, '#ffd23f') +
  big(470, 320, '本集点名次数：0', 12, '#ff8fb1'),
  { act: '片尾卡；最后 3 秒切到网站售货机巷的实时画面', sfx: '《Lobby Time》收尾' }))

P.push(panel(25, 'alley',
  charBox(memeSVG(170), { x: 28, y: 96, overlays: ov(60, 2, 28, 16, `<div style="background:#fff59a;font:900 18px Avenir Next;color:#2b2340;padding:4px 8px;transform:rotate(10deg)">404</div>`) }) +
  big(250, 110, '💥', 60) + sign(400, 150, '404 · 查无此猴', '404: Moonie Not Found') +
  bubble(4, 6, '改名啦！叫我 404！<br><i style="font-weight:500;font-size:12px">New name, who dis? 404!</i>', { fs: 14 }) +
  nameCard('窜天猴 · 网红小火箭', '天天改名，从不长记性', 'right:3%;top:5%'),
  { act: '彩蛋：窜天猴撕掉便签换上“404”，摆个造型原地爆炸，烟散后只剩一块牌子', zh: '窜天猴：改名啦！叫我 404！〔轰〕【牌子】404 · 查无此猴', en: 'Moonie: New name, who dis? 404! *BOOM*', sfx: '尖叫哨笛；爆竹轰' }))
