# 第 3 集 · Where does USDC come from? · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 3 集。本文件由 `video/night-school/ep03-usdc-mint-burn/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 317 词。

## 说明

- 统一比喻：兑换柜台。交 1 美元换一张兑换券（铸造），把券交回来烧掉、拿回 1 美元（销毁），和造币厂的熔炉一致。
- 开头 3 秒公布第 2 集答案 C（任何人）。
- 城里实拍：造币厂，冲压机（铸造）和熔炉（销毁）、按原因分拣的传送带。
- 小测验答案 B（销毁），也给第 4 集 CCTP 先销毁再铸造做铺垫。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. USDC 由 Circle 发行，按 1:1 有美元储备 | U2–U5 |
| 2. 铸造：存入美元，或者从别的链跨进来 | U8–U10 |
| 3. 销毁：赎回美元，或者跨去别的链 | U11–U13 |
| 4. 看铸造和销毁的原因，就知道钱在进城还是出城 | U15–U17、U26 |
| （加）铸造和赎回由获批机构直接办理，个人通常通过交易所等 | U9、U12 |
| （加）次数不等于金额 | U23 |

## 上节课答案

画面：上节课测验卡，C 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: C. Anyone can see it. | 上节课答案：C。<br>任何人都看得到。 |

## 小 402 的傻问题

画面：小 402 推出一台玩具印钞机，咔咔往外吐 USDC；老师走进来，印钞机被盖上禁止章。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] I'm printing myself a million USDC! | [402] 我要给自己印一百万 USDC！ |
| 402-B | [402] Anyone can print it, right? | [402] 谁都能印吧？ |
| U2 | Not so fast, 402. Only minters Circle approves can create USDC. | 没那么简单，402。<br>只有 Circle 批准的铸造方才能铸造 USDC。 |

## 一句话 + 比喻

画面：白卡：USDC · issued by Circle；储备卡：cash + short-term U.S. Treasuries；然后一个兑换柜台：一美元钞票进，一张蓝色兑换券出；券回来被撕掉，钞票退回。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | USDC is issued by Circle, the company that built Arc. | USDC 由 Circle 发行，<br>也就是打造 Arc 的那家公司。 |
| U4 | It's backed by cash and cash-equivalent assets, like short-term U.S. Treasuries. | 它由现金和现金等价物支持，<br>比如美国短期国债。 |
| U5 | Each one is designed to be redeemable for one dollar. | 设计上每一枚<br>都能赎回 1 美元。 |
| U6 | Picture a ticket counter. Hand over a dollar, get a voucher. | 想象一个兑换柜台：<br>交 1 美元，换一张兑换券。 |
| U7 | Bring the voucher back, it gets burned, and you get your dollar. | 把券交回来，券被烧掉，<br>你拿回 1 美元。 |

## 怎么运作：铸造与销毁

画面：左右两半：左边 MINT（冲压），右边 BURN（熔炉）；每说一种原因，就亮起一个小图标：美元存入 / 从别的链进来；赎回美元 / 跨去别的链。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U8 | On a blockchain, handing out a voucher is called minting. | 在链上，发券叫作“铸造”。 |
| U9 | USDC is minted when an approved business deposits dollars with Circle. | 获批的机构把美元存给 Circle，<br>就会铸造 USDC。 |
| U10 | Or when it crosses in from another chain. | 或者它从别的链跨进来。 |
| U11 | Burning the voucher is called, well, burning. | 烧券，<br>就叫“销毁”。 |
| U12 | It's burned when an approved business redeems it for dollars. | 获批的机构把它赎回成美元，<br>它就被销毁。 |
| U13 | Or when it crosses out to another chain. | 或者它跨去别的链。 |
| 402-C | [402] So no free money printer for me? | [402] 所以没有免费印钞机给我？ |
| U14 | Sorry. Every mint is on-chain, for anyone to check. | 抱歉。每次铸造都记在链上，<br>谁都能查。 |

## 进城还是出城

画面：一座小城门：左边箭头进城（铸造，蓝色），右边箭头出城（销毁，橙红）；402 站在城门口当门卫。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U15 | So watch the reasons, and you can tell which way money is moving. | 所以看原因，<br>就知道钱往哪边走。 |
| U16 | A mint from another chain means money coming into town. | 从别的链跨进来的铸造，<br>说明钱在进城。 |
| U17 | A burn to go to another chain means money heading out. | 为了跨去别的链的销毁，<br>说明钱在出城。 |

## 离谱真数据

画面：两个数据框并排：铸造约 2.45 次/分钟、销毁约 3.0 次/分钟；下方一根天平向销毁那边微微倾斜。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U18 | Now some real numbers from Arc mainnet. | 来看主网实测数字。 |
| U19 | In one sample, USDC was minted about two and a half times a minute. | 在一段采样里，<br>USDC 每分钟铸造约 2.5 次。 |
| U20 | It was burned about three times a minute. | 每分钟销毁约 3 次。 |
| U21 | So in that window, burns slightly outnumbered mints. | 所以那一时段，<br>销毁的次数略多于铸造。 |
| 402-D | [402] More burns? Is the town shrinking? | [402] 销毁更多？城要变小了？ |
| U22 | Not necessarily. These are counts, not amounts. | 不一定。<br>这是次数，不是金额。 |

数据框：

1. ≈ 2.5 / min（实测 2.45）· USDC mints · Arc mainnet · Dec 5, 2026
2. ≈ 3.0 / min · USDC burns · Arc mainnet · Dec 5, 2026
3. 注明：count, not amount

## 城里实拍

画面：造币厂录屏：冲压机飞出硬币、熔炉喷火、传送带按原因分拣。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U23 | In Night City, this is the Mint. | 在不夜城，这里是造币厂。 |
| U24 | Every mint fires the press, and new coins fly out. | 每次铸造，冲压机一响，<br>新硬币飞出来。 |
| U25 | Every burn goes into the furnace. | 每次销毁，都送进熔炉。 |
| U26 | And the belts sort them by reason: bridge, vault, or other. | 传送带按原因分拣：<br>跨链桥、金库，或其他。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想自己印个答案，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U27 | No free printers. Every mint has a reason. Watch the gate. | 没有免费印钞机。每次铸造都有原因。<br>盯住城门。 |
| U28 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U29 | Say USDC leaves Arc through CCTP, Circle's own bridge. What happens to it on Arc? | USDC 经 Circle 自己的跨链工具 CCTP<br>离开 Arc，它在 Arc 上会怎样？ |
| U30 | Is it minted, burned, or frozen? | 被铸造、被销毁，<br>还是被冻结？ |
| 402-E | [402] Can I just print the answer myself? | [402] 我能自己印个答案吗？ |
| U31 | Not this time. Answer next class. | 这次不行。<br>答案下节课揭晓。 |

## 小测验

Say USDC leaves Arc through CCTP. What happens to it on Arc?：A. It's minted / B. It's burned / C. It's frozen。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| Not so fast, 402. Only minters Circle approves can create USDC. | Not so fast, four oh two. Only minters Circle approves can create U S D C. |
| USDC is issued by Circle, the company that built Arc. | U S D C is issued by Circle, the company that built Arc. |
| It's backed by cash and cash-equivalent assets, like short-term U.S. Treasuries. | It's backed by cash and cash equivalent assets, like short-term U S Treasuries. |
| USDC is minted when an approved business deposits dollars with Circle. | U S D C is minted when an approved business deposits dollars with Circle. |
| In one sample, USDC was minted about two and a half times a minute. | In one sample, U S D C was minted about two and a half times a minute. |
| Say USDC leaves Arc through CCTP, Circle's own bridge. What happens to it on Arc? | Say U S D C leaves Arc through C C T P, Circle's own bridge. What happens to it on Arc? |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| USDC 由 Circle 发行 | Circle 官网 USDC 页面 | 2026-12-10 核实 |
| 储备为现金和现金等价物（短期美债、隔夜回购），可 1:1 赎回美元；Circle Mint 不对个人开放 | circle.com/usdc、circle.com/transparency | 2026-12-10 核实 |
| Circle 打造 Arc | Arc 文档、Circle 公告 | 2026-12-09 核实 |
| 铸造约 2.45 次/分钟、销毁约 3.0 次/分钟 | 设计文档 §4 第 3 集 | 2026-12-05 实测 |
| 造币厂：冲压 = 铸造，熔炉 = 销毁，按原因分拣（跨链入城/出城、金库、其他） | openspec/specs/venue-mint | — |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | 比喻统一为“烧券”，和熔炉一致；U5 改顺；拆句改成完整句；问句改陈述；U2、U30 不再用 Nope；回顾句不再泄露测验答案；数据段加 402 的“城要变小了？”和“次数不是金额” |
| 产品 | 铸造/赎回改为“获批的机构”（Circle Mint 不对个人开放）；储备用 Circle 原话；U14 不再说“原因都在链上”；传送带原因改为跨链桥、金库、其他；测验限定为经 CCTP 跨出 |
| 两方复核 | U2 中文“发行”改“铸造”；测验题拆成两句 |
