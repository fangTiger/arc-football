# 第 2 集 · What's inside a transaction? · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 2 集。本文件由 `video/night-school/ep02-transaction/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 344 词。

## 说明

- 统一比喻：一笔交易 = 一张明信片，背面印着快递单；快递单五行：寄件人/收件人（地址）、运单号（交易哈希）、班次（区块，呼应第 1 集的黄色大巴，明信片搭大巴）、邮费（手续费）、内容栏（事件日志）。
- 开头 3 秒公布第 1 集答案 B。
- 城里实拍：体育场点开一次传球的详情卡并展开“整笔交易”；灯塔的巨鲸光束。
- 小测验答案 C（任何人），和开场钩子首尾呼应，放进第 3 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 地址：寄件人和收件人，公开的 | U8、U9 |
| 2. 交易哈希：运单号，每笔唯一，能在区块浏览器查到 | U10、U11 |
| 3. 区块：装上了哪一车、什么时候 | U12 |
| 4. 手续费：运费，在 Arc 上用 USDC 付 | U13 |
| 5. 事件日志：内容栏，比如 Transfer；不夜城的画面来自链上数据 | U14–U16 |
| 6. 链上透明：大额转账谁都看得到，有人专门盯巨鲸 | U2、U3、U17–U19、U23–U24、U28–U29 |
| （加）隐私功能在 Arc 路线图上，尚未上线 | U4 |

## 上节课答案

画面：上节课的测验卡缩小出现，B 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. A new block about every half second. | 上节课答案：B。<br>约每半秒一个块。 |

## 小 402 的傻问题

画面：小 402 开心地把一枚币塞进信封，封口贴上爱心；随后信封被老师翻成一张明信片。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] I just sent my friend 5 USDC. Top secret! | [402] 我刚给朋友转了 5 USDC。绝对保密！ |
| 402-B | [402] Nobody else can see it, right? | [402] 别人看不到吧？ |
| U2 | Sorry, 402. Everyone can see it. | 抱歉，402：<br>谁都看得到。 |

## 一句话 + 比喻

画面：白卡：PUBLIC · anyone can read it；路线图小卡 Privacy · planned；然后一张明信片翻到背面，露出快递单。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | On Arc, transactions are public. Anyone can read them. | 在 Arc 上，交易是公开的，<br>谁都能看。 |
| U4 | Opt-in privacy is on Arc's roadmap, but it's not live yet. | 可选的隐私功能在 Arc 路线图上，<br>但现在还没上线。 |
| U5 | So think of a transaction as a postcard, not a sealed letter. | 所以把交易想成一张明信片，<br>而不是密封的信。 |
| U6 | The shipping label is printed right on the back. | 快递单就印在背面。 |

## 读快递单（上）

画面：大号快递单卡片，五行逐行点亮：FROM / TO、TX HASH、BLOCK；说到区块时一辆黄色大巴从卡片下方开过。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U7 | Let's read the label, line by line. | 我们逐行读这张单子。 |
| U8 | First line: who sent it, and who gets it. Both are addresses. | 第一行：谁寄、谁收，<br>都是地址。 |
| U9 | An address doesn't show your name, but everything it does is public. | 地址上没有你的名字，<br>但它做的每件事都公开。 |
| U10 | The transaction hash is the tracking number. | 交易哈希就是运单号。 |
| U11 | Each one is unique. Paste it into a block explorer to find it. | 每笔都独一无二，<br>贴进区块浏览器就能查到。 |
| U12 | The block tells you which bus your postcard rode, and when. | 区块告诉你，这张明信片<br>搭的是哪一班大巴、什么时候。 |
| 402-C | [402] Bus? Oh! The yellow ones from last class! | [402] 大巴？哦！上节课那些黄色的！ |

## 读快递单（下）

画面：快递单下半部分：FEE 一行（USDC 邮票）；CONTENTS 一行展开成 Transfer：from → to · amount；最后单子化成一个小小的不夜城剪影。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U13 | The fee is the postage. On Arc, it's paid in USDC. | 手续费就是邮费，<br>在 Arc 上用 USDC 付。 |
| U14 | Then the event logs: the contents line on the label. | 接着是事件日志，<br>相当于单子上的“内容”一栏。 |
| U15 | A Transfer event says who sent how much to whom. | Transfer 事件写明<br>谁给谁转了多少。 |
| U16 | Night City is drawn from on-chain data like this. | 不夜城的画面，<br>都来自这样的链上数据。 |

## 链上透明与巨鲸

画面：小 402 的 0.006 USDC 小票被放大到全屏，402 脸红、屏幕被打上马赛克；然后海面上浮起一头霓虹巨鲸，身上标着 ≥ 100,000 USDC。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-D | [402] Wait. So everyone saw me pay 0.006 USDC for a joke? | [402] 等等，那大家都看到我花 0.006 USDC 买了个笑话？ |
| U17 | Yes. And it stays on the chain for good. | 对，而且会一直留在链上。 |
| U18 | Because it's all public, people watch the big transfers. | 正因为全公开，<br>有人专门盯着大额转账。 |
| U19 | Wallets that move huge amounts are nicknamed whales. | 动辄转出巨款的钱包，<br>被叫作“巨鲸”。 |

## 离谱真数据

画面：一镜一个虚线数据框；第二个框旁边一头小鲸鱼每隔一会儿游过。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U20 | Now some real numbers from Arc mainnet. | 来看几个主网实测数字。 |
| U21 | USDC changed hands about 5,400 times an hour. | USDC 每小时<br>约转账 5,400 笔。 |
| U22 | On average, that's one and a half transfers every second. | 平均下来，<br>每秒 1.5 笔。 |
| U23 | Transfers of 100,000 USDC or more happen about 1.6 times a minute. | 10 万 USDC 以上的大额转账，<br>每分钟约 1.6 笔。 |
| U24 | That's a big one roughly every forty seconds. | 差不多每 40 秒<br>就有一笔大额转账。 |

数据框：

1. ≈ 5,400 / hour · USDC transfers on Arc · Arc mainnet · Nov 19, 2026（换算：平均每秒约 1.5 笔）
2. ≈ 1.6 / min · transfers of 100,000 USDC or more · Arc mainnet · Dec 5, 2026（换算：平均约每 40 秒一笔）

## 城里实拍

画面：体育场录屏：点开一次传球，展开“整笔交易”；再切灯塔：光束扫向巨鲸落点。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U25 | This is happening right now in Night City. | 这些此刻正在不夜城里发生。 |
| U26 | In the Stadium, the biggest USDC transfers become passes on the pitch. | 在体育场，<br>大额 USDC 转账会变成场上的传球。 |
| U27 | Tap a pass, and you can read its whole label. | 点开一次传球，<br>就能读到整张快递单。 |
| U28 | At the Lighthouse, the beam swings toward each whale. | 在灯塔，<br>光束扫向每一头巨鲸。 |
| U29 | Blue for 100,000, white for a million, gold for ten million. | 蓝色 10 万，白色 100 万，<br>金色 1,000 万。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想花 0.006 USDC 把答案保密，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U30 | Public postcards. Five-line labels. Whales in plain sight. | 公开的明信片，五行快递单，<br>一览无余的巨鲸。 |
| U31 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U32 | Who can see 402's 5 USDC transfer? | 谁能看到 402<br>那笔 5 USDC 的转账？ |
| U33 | Just the friend, just the two of them, or anyone? | 只有朋友、只有他俩，<br>还是任何人？ |
| 402-E | [402] Can I keep my answer private for 0.006 USDC? | [402] 0.006 USDC，能把我的答案保密吗？ |
| U34 | Nope. Nice try. Answer next class. | 不行，想得美。<br>答案下节课揭晓。 |

## 小测验

Who can see 402's 5 USDC transfer?：A. Just the friend / B. Just the two of them / C. Anyone。答案 C，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| USDC changed hands about 5,400 times an hour. | U S D C changed hands about five thousand four hundred times an hour. |
| Transfers of 100,000 USDC or more happen about 1.6 times a minute. | Transfers of a hundred thousand U S D C or more happen about one point six times a minute. |
| In the Stadium, the biggest USDC transfers become passes on the pitch. | In the Stadium, the biggest U S D C transfers become passes on the pitch. |
| Blue for 100,000, white for a million, gold for ten million. | Blue for a hundred thousand, white for a million, gold for ten million. |
| Who can see 402's 5 USDC transfer? | Who can see four oh two's five U S D C transfer? |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| 交易公开、可在区块浏览器查到 | Arc 主网区块浏览器 explorer.arc.io（项目 src/config.js） | 2026-12-10 核实 |
| 隐私功能在路线图上、尚未上线（Arc Privacy Sector · Planned） | Arc 文档 System overview | 2026-12-09 核实 |
| 手续费用 USDC 付 | Arc 文档 Stablecoin-native model | 2026-12-09 核实 |
| USDC 转账约 5,400 笔/小时 | 设计文档 §4 第 2 集 | 2026-11-19 实测 |
| 10 万 USDC 以上转账约 1.6 笔/分钟 | 设计文档 §4 第 2 集 | 2026-12-05 实测 |
| 平均每秒 1.5 笔、约每 40 秒一笔大额转账 | 由上面两个实测数字换算（5,400 ÷ 3,600；60 ÷ 1.6 ≈ 37.5 秒） | — |
| 灯塔档位：蓝 ≥10 万、白 ≥100 万、金 ≥1,000 万 | openspec/specs/venue-lighthouse | — |
| 0.006 USDC（小 402 的固定梗） | 设计文档 §2.1、第 6 集 x402 中位数 | 2026-11-19 实测 |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | 明信片/包裹混用统一为明信片；事件日志改称“内容栏”；U1、U8、U23 改顺口；U11 缩短 |
| 导演 | 小测验改考本集误解（谁能看到 402 的转账），答案“任何人”，和钩子呼应 |
| 导演 | 402 的固定梗换成脸红打码，不再重复死机冒烟 |
| 产品 | U26 球场只放大额 USDC 转账，不是每笔；U16 改成“来自链上数据”；U24 改成平均每 40 秒一笔大额转账 |
| 产品 | U4 改为“可选的隐私功能”；U22 加 on average；U34 加 on Arc today，避免和隐私路线图矛盾 |
| 导演（第二轮） | U34 不再说 it's public，避免泄露测验答案；U24 避免和 U22 重复 On average |
