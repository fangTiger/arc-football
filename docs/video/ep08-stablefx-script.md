# 第 8 集 · Swapping dollars for euros: StableFX · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 8 集。本文件由 `video/night-school/ep08-stablefx/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 323 词。

## 说明

- 统一比喻：换汇柜台中间放一个保险箱，两边的钱都放进去才开箱。
- 开头 3 秒公布第 7 集答案 B（ERC-8004 代理身份是一个 NFT）。
- 核实：RFQ 询价、链下撮合、链上托管结算；需许可，只对审核过的机构开放，402 用不了（笑点）。
- 不点任何机构名；成交价不是报价，不构成建议。
- 小测验答案 B（双方都交付后才结算），放进第 9 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. EURC 是 Circle 发行的欧元稳定币 | U3 |
| 2. StableFX 让 USDC 和 EURC 在链上直接成交（核实后：链下询价、链上交割） | U4–U6 |
| 3. 四步：录单 → 买方交付 → 卖方交付 → 结算，托管保证双方都交付了才结算 | U8–U13 |
| 4. 链上成交价是实际成交，不是报价 | U14、U21 |
| （加）需许可，只对审核过的机构开放 | U7 |

## 上节课答案

画面：上节课测验卡，B 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. Your agent ID is an NFT. | 上节课答案：B。<br>代理身份是一个 NFT。 |

## 小 402 的傻问题

画面：小 402 拎着一袋美元站在银行门口长长的队尾，门上挂着“9:00–17:00”。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] Dollars to euros? I'd better line up at the bank. | [402] 美元换欧元？<br>我得去银行排队了。 |
| U2 | On Arc, there's another way. Dollar coins can swap for euro coins on-chain. | 在 Arc 上还有别的办法：<br>美元币可以在链上直接换欧元币。 |

## 两种币 + StableFX

画面：左边蓝色 USDC 硬币，右边紫色 EURC 硬币；中间换汇柜台，柜台上放一个保险箱。 说到“只对审核过的机构开放”时，柜台前拉起天鹅绒围绳，挂 INSTITUTIONS ONLY 牌子，402 被挡在绳外。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | You know USDC, the digital dollar. EURC is its euro cousin, also issued by Circle. | USDC 是数字美元，你已经认识了。<br>EURC 是它的欧元表亲，也由 Circle 发行。 |
| U4 | StableFX is Circle's FX engine on Arc. Several liquidity providers compete to quote. | StableFX 是 Circle 在 Arc 上的换汇引擎，<br>几家流动性提供方抢着报价。 |
| U5 | The price is agreed off-chain, through a request for quote. | 价格在链下谈：<br>先询价，再接受报价。 |
| U6 | Then the money changes hands on-chain. | 然后钱在链上交割。 |
| 402-B | [402] Great, sign me up! | [402] 太好了，给我开户！ |
| U7 | Sorry, it's only for approved institutions. But we can still watch. | 不好意思，只对审核过的机构开放。<br>不过我们可以看。 |

## 保险箱四步

画面：柜台中间的保险箱；四步依次亮：录单 → 买方放入 USDC → 卖方放入 EURC → 开箱，两边各拿走对方的币；如果一方没放，箱子不开，钱原路退回。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U8 | Picture a safe in the middle of the counter. | 想象柜台中间放着一个保险箱。 |
| U9 | Step one, the trade is recorded. | 第一步，录单。 |
| U10 | Step two, the side that asked for the quote puts in its coins. | 第二步，<br>询价的一方放进自己的币。 |
| U11 | Step three, the side that gave the quote puts in the other currency. | 第三步，<br>报价的一方放进另一种币。 |
| U12 | Step four, the safe opens, and each side gets the other's coins. | 第四步，开箱，<br>双方各拿走对方的币。 |
| U13 | Both sides settle together, or not at all. Nobody gets stuck halfway. | 要么双方一起结算，要么都不结算，<br>没人会卡在半路。 |
| 402-C | [402] So nobody can run off with the money! | [402] 所以谁也卷不走钱！ |

## 成交价不是报价

画面：汇率牌：1 EURC = x USDC（成交价）；旁边小字“actual trade, not a quote”。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U14 | The rate on our board comes from real trades. Not a quote, and not advice. | 我们汇率牌上的价，来自实际成交。<br>不是报价，也不构成建议。 |

## 离谱真数据

画面：数据框依次：7 天约 1,100 笔，流入 1,932 万 USDC、1,643 万 EURC；EURC 7 天转账 50,901 笔、共约 2.11 亿；手续费事件里两个数额都是 0。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U15 | Now some real numbers from Arc mainnet. | 来看主网实测数字。 |
| U16 | In 7 days, about 1,100 trades went through the safe. | 7 天里，约 1,100 笔交易经过了保险箱。 |
| U17 | About 19 million USDC and 16 million EURC went in. | 放进去约 1,900 万 USDC，<br>和 1,600 万 EURC。 |
| U18 | That week, EURC moved over 50,000 times, about 211 million in all. Most of it never touched StableFX. | 同一周，EURC 转账超过 5 万次，共约 2.11 亿，<br>大多和 StableFX 无关。 |
| 402-D | [402] And the desk's cut? | [402] 那柜台抽多少？ |
| U19 | In the on-chain fee records we checked, the fee fields read zero. That's all the chain shows us. | 我们查到的链上手续费记录里，费用一栏都是零。<br>链上只能看到这么多。 |

数据框：

1. ≈ 1,100 trades in 7 days · 19.32M USDC + 16.43M EURC in · Arc mainnet · to Nov 19, 2026
2. EURC: 50,901 transfers · ≈ 211M EURC in 7 days · mostly outside StableFX · Arc mainnet · to Nov 19, 2026
3. on-chain fee records checked: fee fields 0 · Arc mainnet · Dec 6, 2026

## 城里实拍

画面：汇兑所录屏：席位、汇率牌、K 线；一笔成交走完四步。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U20 | In Night City, this is the Night Exchange. | 在不夜城，这里是汇兑所。 |
| U21 | Trades walk through the four steps. The rate board shows the latest real price. | 交易在这里走完四步。<br>汇率牌显示最近一次的实际成交价。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想先拿欧元再付美元，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U22 | USDC and EURC. A safe in the middle. A real price. | USDC 和 EURC，<br>中间一个保险箱，一个真实成交价。 |
| U23 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U24 | In StableFX, when does a trade settle? | 在 StableFX 里，<br>一笔交易什么时候结算？ |
| U25 | When one side pays, when both sides have paid in, or when the bank opens? | 一方付钱时、双方都交付后，<br>还是银行开门时？ |
| 402-E | [402] Give me the answer now, I'll pay later! | [402] 先给我答案，我回头再付！ |
| U26 | Not a chance. Answer next class. | 想都别想。<br>答案下节课揭晓。 |

## 小测验

In StableFX, when does a trade settle?：A. When one side pays / B. When both sides have paid in / C. When the bank opens。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| You know USDC, the digital dollar. EURC is its euro cousin, also issued by Circle. | You know U S D C, the digital dollar. E U R C is its euro cousin, also issued by Circle. |
| StableFX is Circle's FX engine on Arc. Several liquidity providers compete to quote. | Stable F X is Circle's F X engine on Arc. Several liquidity providers compete to quote. |
| In 7 days, about 1,100 trades went through the safe. | In seven days, about eleven hundred trades went through the safe. |
| About 19 million USDC and 16 million EURC went in. | About nineteen million U S D C and sixteen million E U R C went in. |
| That week, EURC moved over 50,000 times, about 211 million in all. Most of it never touched StableFX. | That week, E U R C moved over fifty thousand times, about two hundred eleven million in all. Most of it never touched Stable F X. |
| USDC and EURC. A safe in the middle. A real price. | U S D C and E U R C. A safe in the middle. A real price. |
| In StableFX, when does a trade settle? | In Stable F X, when does a trade settle? |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| StableFX：建在 Arc 上的机构级换汇引擎，RFQ 询价、链下撮合、链上托管结算，两边同时结算或都不结算；需许可、面向审核过的机构 | developers.circle.com/stablefx | 2026-12-10 核实 |
| EURC 是 Circle 发行的欧元稳定币 | developers.circle.com（StableFX 支持 USDC、EURC） | 2026-12-10 核实 |
| 四步：录单、买方交付、卖方交付、结算；链上成交价不是报价，不构成建议 | openspec/specs/venue-fx | — |
| 7 天约 1,100 笔，流入 1,932 万 USDC、1,643 万 EURC；EURC 7 天转账 50,901 笔、约 2.11 亿 | 设计文档 §4 第 8 集 | 2026-11-19 实测 |
| 手续费事件里的两个数额都是 0 | 设计文档 §4 第 8 集 | 2026-12-06 实测 |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | 402-C 改“谁也卷不走钱”（402 用不了）；U26 改“想都别想”免泄露；U2、U21 拆句；字幕数字与口播对齐；U18 补单位；U19 说明“费用一栏”；画面加 INSTITUTIONS ONLY 围绳 |
| 产品 | U10、U11 改为询价方 / 报价方（taker、maker 不固定币种），测验 A 改 “When one side pays”；U19 只说“链上记录看到的”，成本可能含在报价里；U4 改“换汇引擎，几家流动性提供方抢报价”；U18 加“大多不经过 StableFX”；U14 与场所固定说明对齐；U21 不说 each |
| 两方复核 | U18 拆成两句：EURC 一周转账超过 5 万次，共约 2.11 亿；大多和 StableFX 无关 |
