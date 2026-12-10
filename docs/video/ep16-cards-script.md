# 第 16 集 · Your card, recorded on-chain · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 16 集。本文件由 `video/night-school/ep16-cards/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 305 词。

## 说明

- 统一比喻：你刷卡背后的那张对账单。
- 开头 3 秒公布第 15 集答案 B（代理人身份证也是 NFT）。
- 只讲链上公开事实和总数比例，不涉及任何个人；画面不出现钱包地址、交易哈希、单笔金额。
- 邮局固定说明：数据来自 Wirex 公开的合约，本项目与其无关联。
- 最后一集：没有小测验，改成“毕业”收尾。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 卡组织 Wirex 用 Arc 记录出入账，公开合约地址、主合约源码已验证（片中不提牌照，见 changes） | U5–U6 |
| 2. 每笔记录带交易类型 | U7 |
| 3. 带法币币种 | U8 |
| 4. 全球作息：欧洲深夜，亚太币种占比上升 | U14–U17 |

## 上节课答案

画面：上节课测验卡，B 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. An agent's ID is an NFT too. | 上节课答案：B。<br>代理人身份证也是 NFT。 |

## 小 402 的傻问题

画面：402 端着一杯咖啡，头顶一个大问号。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] On-chain payments are far from everyday life. Right? | [402] 链上支付，<br>离日常生活还远着呢吧？ |
| U2 | Closer than you think. Somewhere, a card tap is being recorded on Arc right now. | 比你想的近。<br>此刻就有一笔刷卡，正记录在 Arc 上。 |

## 刷卡背后的对账单

画面：一张卡轻触读卡器，背后的对账单多出一行；对账单滑进一个写着 Arc 的信封。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | Think of the statement behind your card. | 想想你那张卡背后的对账单。 |
| U4 | Every tap adds a line: what kind of payment, which currency, how much. | 每刷一次，就多一行：<br>什么类型、什么币种、多少钱。 |
| U5 | A card company called Wirex records lines like these on Arc. | 有一家叫 Wirex 的卡公司，<br>在 Arc 上记录这样的流水。 |
| U6 | It published its contract addresses, and the main contract's code is verified. | 它公开了合约地址，<br>主合约的源码经过验证。 |

## 一行记录里有什么

画面：一行放大的记录：类型邮票（刷卡、网购、ATM、SEPA）、币种邮戳（EUR、USD、GBP、SGD、AUD）。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U7 | Each record says what kind of payment it was. In a shop, online, at a cash machine, a bank transfer, and more. | 每条记录写着付款类型：<br>线下刷卡、网购、ATM 取现、银行转账，等等。 |
| U8 | It names the currency too: euros, dollars, pounds, Singapore and Australian dollars, and more. | 也写着币种：欧元、美元、英镑、<br>新加坡元、澳元，等等。 |
| 402-B | [402] So my coffee is on-chain? | [402] 那我的咖啡也上链了？ |
| U9 | Only if your card runs on a setup like this. Names aren't on-chain. Wallet addresses are, and they can be linked. | 只有用这类卡才会上链。<br>链上没有名字，但有钱包地址，地址可能被关联到人。 |
| U10 | In this video, we only look at totals. | 这节课，<br>我们只看总数。 |

## 离谱真数据

画面：数据框：24 小时 28,800 条、约 9,500 个钱包、欧元 84%；一条 24 小时的时钟环，欧洲夜里亚太币种升到约五分之一。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U11 | Now some real numbers from Arc mainnet, over 24 hours. | 来看主网实测，<br>24 小时的数据。 |
| U12 | About 28,800 records. That's roughly 20 a minute, from about 9,500 wallets. | 约 28,800 条记录，约每分钟 20 条，<br>来自约 9,500 个钱包。 |
| U13 | Euros make up 84 percent. About three in four records are card payments, in shops and online. | 欧元占 84%；<br>约四分之三是线下刷卡和网购。 |
| U14 | Now watch the clock. At one in the morning UTC, Europe is asleep. | 再看时钟：<br>世界时凌晨 1 点，欧洲睡了。 |
| U15 | Asia-Pacific currencies jump to about a fifth of the records. | 亚太币种的占比，<br>涨到约五分之一。 |
| U16 | In European daytime, they're only one to three percent. | 欧洲白天，<br>它们只占 1% 到 3%。 |
| U17 | Europe sleeps. Asia-Pacific currencies are already busy. | 欧洲睡了，<br>亚太币种已经忙起来了。 |
| 402-C | [402] Night City never sleeps! | [402] 不夜城果然不睡！ |

数据框：

1. ≈ 28,800 records in 24 h · ≈ 20 / min · ≈ 9,500 wallets · Arc mainnet · 24 h to Dec 10, 2026
2. EUR 84% · mostly card payments, in shops and online · Arc mainnet · 24 h to Dec 10, 2026
3. 1 a.m. UTC: Asia-Pacific currencies ≈ 21% · European daytime: 1–3% · Arc mainnet · 24 h to Dec 10, 2026

## 城里实拍

画面：邮局录屏：出账是一封盖着币种邮戳的信投进邮袋，入账是邮递员把信送回信格墙。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U18 | In Night City, this is the Post Office. | 在不夜城，这里是邮局。 |
| U19 | Each payment is a letter, stamped with its currency and dropped in a mailbag. | 每一笔付款是一封信，<br>盖上币种邮戳，投进邮袋。 |
| U20 | The data comes from Wirex's public contracts. This project isn't affiliated with Wirex. | 数据来自 Wirex 公开的合约，<br>本项目与其无关联。 |
| U21 | Not a recommendation of any card or company. | 不构成对任何卡或公司的推荐。 |

## 毕业

画面：16 张课程小卡依次点亮；最后一次下课铃；老师和 402 挥手；片尾字幕。 402 举起毕业证闪光（只是动画，不真铸造）。片尾小字：Unofficial explainer · Not affiliated with Circle · Not investment advice。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U22 | Sixteen classes. Dollars for gas. Half-second blocks. Agents that pay. And now, card payments. | 十六节课：用美元付 gas、半秒一块、<br>会付钱的代理，现在还有刷卡支付。 |
| U23 | That's the bell. The last one. | 下课铃响了。<br>最后一次。 |
| U24 | Thanks for coming to Night School. | 谢谢你来上夜校。 |
| 402-D | [402] Do I get an NFT diploma? | [402] 我能拿一张 NFT 毕业证吗？ |
| U25 | Here's yours. Number 402. One of a kind. Class dismissed, for good. | 给你，编号 402，独一无二。<br>这回是真的下课了。 |

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| Answer from last class: B. An agent's ID is an NFT too. | Answer from last class: B. An agent's I D is an N F T too. |
| Now some real numbers from Arc mainnet, over 24 hours. | Now some real numbers from Arc mainnet, over twenty-four hours. |
| About 28,800 records. That's roughly 20 a minute, from about 9,500 wallets. | About twenty-eight thousand eight hundred records. That's roughly twenty a minute, from about nine thousand five hundred wallets. |
| Euros make up 84 percent. About three in four records are card payments, in shops and online. | Euros make up eighty-four percent. About three in four records are card payments, in shops and online. |
| In European daytime, they're only one to three percent. | In European daytime, they're only one to three percent. |
| Here's yours. Number 402. One of a kind. Class dismissed, for good. | Here's yours. Number four oh two. One of a kind. Class dismissed, for good. |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| Wirex 公开 Arc 主网 ContractRegistry；FundsManagement 为 OZ 透明代理，实现在 Sourcify 验证；事件含类型、ISO 币种、法币金额 | docs/plans/2026-12-07-post-courier-verification.md；docs.wirexapp.com | 2026-12-07 核实 |
| 24 小时 28,800 条（出 23,858、入 4,942），约 9,500 个钱包；EUR 84%；刷卡 11,778、网购 9,107；UTC 1 点亚太约 21%，欧洲白天 1–3% | 主网 RPC 只读探测（只统计，不保存地址） | 截至 2026-12-10 的 24 小时 |
| 邮局固定说明：数据来自 Wirex 公开的合约，本项目与其无关联；场景不出现发卡机构名称、logo、配色 | openspec/specs/venue-post | — |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | U7 拆句；时钟段加欧洲白天 1–3% 的对照和 402“不夜城果然不睡”；毕业梗改为编号 402 的独一无二毕业证（回扣第 15 课）；U19 改全系列回顾。未采纳：“The settling happens on Arc”（与产品“结算改记录”冲突）、“We never store addresses”（网站详情卡会显示地址） |
| 产品 | settled 改 recorded；主合约源码已验证；隐私说法改为“只有用这类卡才上链，链上有地址、可能被关联，本片只看总数”；三分之四是刷卡和网购；“亚太币种已经忙起来”；加“不构成推荐” |
| 牌照分歧 | 导演要求补“持牌”或作者确认；产品认为不提牌照合适。我们没有独立核实 Wirex 的具体牌照，按事实从严，片中不提牌照，设计文档注明 |
| 两方复核 | U9 拆句；U22 “your card” 改 “card payments”；牌照分歧导演接受产品意见 |
