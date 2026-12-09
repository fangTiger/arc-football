# 第 4 集 · Crossing chains: burn, then mint · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 4 集。本文件由 `video/night-school/ep04-cctp/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 315 词。

## 说明

- 统一比喻：不是寄存行李领手牌（锁定 + 包装币），而是这头销户、那头开户。
- Circle 签发的证明 = 一张签了字的回执（固定颜色：Arc 青 #3ad6ff）。
- 开头 3 秒公布第 3 集答案 B（在 Arc 上被销毁），正好接上本集。
- 城里实拍：跨链桥，标准档货车、快速档跑车，车道按对端链命名。
- 小测验答案 B（原生 USDC），放进第 5 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 不发包装币：源链销毁、目标链铸造，到账的始终是原生 USDC | U3–U7 |
| 2. 流程：源链销毁 → Circle 签发证明 → 目标链铸造 | U8–U11 |
| 3. 两档速度：标准档等源链完全确认；快速档提前放行（门槛 2000 对 1000）；城里标准档货车、快速档跑车 | U12–U17、U23–U24 |
| （加）标准档多数线路免 CCTP 费用、gas 照付；快速档收少量费用并有共享额度；从 Arc 出发本来就快 | U13、U15、U16、U18 |

## 上节课答案

画面：上节课测验卡，B 选项亮起打勾；一枚 USDC 掉进熔炉。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. On Arc, it gets burned. | 上节课答案：B。<br>在 Arc 上，它被销毁。 |

## 小 402 的傻问题

画面：小 402 拖着一个大行李箱来到桥头，伸手要领一张手牌（IOU）；老师走进来，手牌被划掉。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] I'm moving my USDC to another chain! | [402] 我要把 USDC 搬到别的链去！ |
| 402-B | [402] The bridge locks it up and hands me an IOU, right? | [402] 桥把它锁起来，给我一张欠条，对吧？ |
| U2 | Not with CCTP. Nothing gets locked up. | 用 CCTP 就不是。<br>什么都不用锁。 |

## 一句话 + 比喻

画面：左：寄存行李领手牌（锁箱 + 包装币，打叉）；右：这头销户、那头开户（两本存折，一本作废、一本新开）。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | CCTP is Circle's Cross-Chain Transfer Protocol. | CCTP 是 Circle 的<br>跨链转账协议。 |
| U4 | Many bridges lock your coins and give you a wrapped copy. | 很多跨链桥会锁住你的币，<br>给你一份包装币。 |
| U5 | It's like checking your luggage for a claim ticket. Basically, an IOU. | 就像寄存行李领一张手牌，<br>说白了就是一张欠条。 |
| U6 | CCTP works differently. It cancels the money here and issues it fresh over there. | CCTP 不一样：<br>这头注销，那头新发。 |
| U7 | No wrapped copies. What arrives is native USDC. | 没有包装币，<br>到账的是原生 USDC。 |

## 怎么运作：三步

画面：三格流程：1 源链熔炉（销毁）→ 2 Circle 盖章签字的回执（证明）→ 3 目标链冲压（铸造）；一张回执沿虚线从左飞到右。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U8 | It takes three steps. | 一共三步。 |
| U9 | One. Your USDC is burned on the chain it's leaving. | 第一步：USDC 在它要离开的那条链上<br>被销毁。 |
| U10 | Two. Circle checks the burn and signs a receipt, called an attestation. | 第二步：Circle 核对销毁，<br>签一张回执，叫作“证明”。 |
| U11 | Three. The receipt goes to the other chain. Fresh USDC is minted there. | 第三步：回执送到另一条链，<br>那边铸造出新的 USDC。 |
| 402-C | [402] Burned here, minted there. Just like last class! | [402] 这头销毁，那头铸造。跟上节课一样！ |

## 两档速度

画面：两条车道：上面货车 STANDARD（等源链完全确认，无 CCTP 手续费），下面跑车 FAST（几秒，少量费用，有额度）；最后一个 Arc 小卡：从 Arc 出发约 0.5 秒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U12 | CCTP has two speeds. | CCTP 有两档速度。 |
| U13 | Standard waits for full finality. It's free on most routes, though you still pay gas. | 标准档等源链完全确认，<br>多数线路免 CCTP 费用，gas 照付。 |
| U14 | From Ethereum, that's about fifteen to nineteen minutes. | 从以太坊出发，<br>大约要 15 到 19 分钟。 |
| U15 | Fast usually gets the receipt in seconds, for a small fee. | 快速档通常几秒就拿到回执，<br>收一点费用。 |
| U16 | And there's a shared cap on how much can go the fast way. | 走快速档的金额<br>有一个共享的上限。 |
| U17 | In the code, Standard asks for finality level 2000. Fast needs only 1000. | 在代码里，标准档的确认门槛是 2000，<br>快速档只要 1000。 |
| U18 | From Arc, it's final in about half a second. So Standard is already quick. | 从 Arc 出发，约半秒就确认，<br>标准档本来就快。 |

## 离谱真数据

画面：一个数据框：CCTP + Gateway 合计约 3 笔/分钟；旁边一个小预告牌 NEXT CLASS: Gateway。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U19 | Now a real number from Arc mainnet. | 来看一个主网实测数字。 |
| U20 | CCTP and Gateway handled about three transfers a minute, in and out. | CCTP 和 Gateway 合计，<br>进出每分钟约 3 笔。 |
| 402-D | [402] Gate... what? | [402] Gate……啥？ |
| U21 | Gateway. That's next class. | Gateway，下节课讲。 |

数据框：

1. ≈ 3 / min · CCTP + Gateway crosschain transfers · Arc mainnet · Dec 6, 2026

## 城里实拍

画面：跨链桥录屏：货车与跑车在不同车道过桥，车道牌写着对端链名。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U22 | In Night City, this is the Bridge. | 在不夜城，这里是跨链桥。 |
| U23 | Standard transfers roll across as trucks. | 标准档跨链，<br>是开过桥的货车。 |
| U24 | Fast ones zip by as sports cars. | 快速档，<br>是一闪而过的跑车。 |
| U25 | The busiest chains each get their own lane. | 最忙的几条链，<br>各有一条车道。 |
| U26 | Those armored vans are Gateway. | 那些运钞车，是 Gateway。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想领一张答案欠条，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U27 | Burn here. A signed receipt. Mint there. | 这头销毁，签字回执，<br>那头铸造。 |
| U28 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U29 | With CCTP, what lands on the other chain? | 用 CCTP 跨链，<br>到对面那条链的是什么？ |
| U30 | A wrapped token, native USDC, or some other coin? | 包装币、原生 USDC，<br>还是别的币？ |
| 402-E | [402] Can I get an IOU for the answer? | [402] 能先给我一张答案的欠条吗？ |
| U31 | Not in my class. Answer next class. | 我的课上不行。<br>答案下节课揭晓。 |

## 小测验

With CCTP, what lands on the other chain?：A. A wrapped token / B. Native USDC / C. Some other coin。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| Not with CCTP. Nothing gets locked up. | Not with C C T P. Nothing gets locked up. |
| CCTP is Circle's Cross-Chain Transfer Protocol. | C C T P is Circle's Cross Chain Transfer Protocol. |
| It's like checking your luggage for a claim ticket. Basically, an IOU. | It's like checking your luggage for a claim ticket. Basically, an I O U. |
| CCTP works differently. It cancels the money here and issues it fresh over there. | C C T P works differently. It cancels the money here and issues it fresh over there. |
| No wrapped copies. What arrives is native USDC. | No wrapped copies. What arrives is native U S D C. |
| One. Your USDC is burned on the chain it's leaving. | One. Your U S D C is burned on the chain it's leaving. |
| Three. The receipt goes to the other chain. Fresh USDC is minted there. | Three. The receipt goes to the other chain. Fresh U S D C is minted there. |
| CCTP has two speeds. | C C T P has two speeds. |
| In the code, Standard asks for finality level 2000. Fast needs only 1000. | In the code, Standard asks for finality level two thousand. Fast needs only one thousand. |
| CCTP and Gateway handled about three transfers a minute, in and out. | C C T P and Gateway handled about three transfers a minute, in and out. |
| With CCTP, what lands on the other chain? | With C C T P, what lands on the other chain? |
| A wrapped token, native USDC, or some other coin? | A wrapped token, native U S D C, or some other coin? |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| CCTP 源链销毁、目标链铸造原生 USDC，Circle 签发证明（attestation） | developers.circle.com/cctp | 2026-12-10 核实 |
| 标准档等硬最终确认，免 CCTP 手续费；以太坊约 15–19 分钟 | developers.circle.com/cctp/required-block-confirmations、cctp/concepts/fees | 2026-12-10 核实 |
| finality 门槛：标准档 2000、快速档 1000 | developers.circle.com/cctp/concepts/fees（finalityThreshold） | 2026-12-10 核实 |
| 快速档“通常几秒”签发，按线路收费，有快速档额度（allowance） | 同上 | 2026-12-10 核实 |
| Arc 作为源链：1 个块、约 0.5 秒 | developers.circle.com/cctp/required-block-confirmations | 2026-12-10 核实 |
| CCTP + Gateway 合计约 3 笔/分钟 | 设计文档 §4 第 4 集 | 2026-12-06 实测 |
| 城里：快速档（门槛 ≤1000）跑车、标准档（≥2000）货车、车道按对端链 | openspec/specs/venue-bridge | — |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | 补门槛 2000 对 1000；U17 问句改陈述；U10 去掉重复的 signs/signed；U11 拆句；U5 接上“欠条”；收尾不再排除选项；cross-chain 读法 |
| 产品 | 标准档改为多数线路免费、gas 照付；快速档“通常几秒”、额度是共享的；U19 改为进出合计（不全是跨链）；车道改为最忙的几条链；U6 改成“这头注销、那头新发”；城里补一句运钞车 = Gateway |
| 两方复核 | 运钞车句改陈述；门槛数字补读法；测验 C 换成“别的币”，避免和 A 重复 |
