# 第 6 集 · How do machines pay? x402 · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 6 集。本文件由 `video/night-school/ep06-x402/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 347 词。

## 说明

- 小 402 的身世集：它的名字就来自 HTTP 402。
- 统一比喻：投币自动售货机。投一次币，拿走一次结果。
- 开头 3 秒公布第 5 集答案 B，要说全“转账费为零，gas 照付”。
- 核实：游戏厅占卜（Yarrow）是普通钱包转账，不走 x402，片中只做对照。
- 不点任何服务商名；不说付款方是 AI（售货机巷规定）。
- 小测验答案 B（facilitator 代为上链），放进第 7 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. HTTP 402 本义“需要付款”，x402 让接口直接回“付钱再给你” | U3–U6、U8–U9 |
| 2. 付款人只签一个授权（EIP-3009），由别人代为上链，付款人不用自己付手续费 | U10–U11 |
| 3. 金额可以小到不到一分钱，按次收费 | U13–U14、U20 |
| 4. 例子：游戏厅占卜每次 0.05 USDC（核实后改为对照：它是普通钱包转账） | U15–U17 |
| （加）x402 最早由 Coinbase 推出的开放标准 | U6 |
| （加）看不出付款方是人、脚本还是 AI | U26 |

## 上节课答案

画面：上节课测验卡，B 选项亮起打勾，小字 gas still applies。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. Zero transfer fee. Gas still applies. | 上节课答案：B。<br>转账费为零，gas 照付。 |

## 小 402 的傻问题

画面：小 402 翻遍口袋，只翻出一张空白卡片；老师笑着指了指它胸前的 #402 工牌。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] I'm an AI. I don't even have a bank card. | [402] 我是 AI，连银行卡都没有。 |
| 402-B | [402] So how do I buy anything? | [402] 那我怎么买东西？ |
| U2 | Funny you should ask. You're named after the answer. | 问得好。<br>你的名字就是答案。 |

## 402 的来历

画面：浏览器小窗依次弹出状态码：200 OK（绿）、404 Not Found（灰）、402 Payment Required（粉，落灰的旧牌子被擦亮）；402 工牌发光。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | Every reply on the web comes with a status code. | 网页的每一次回复，<br>都带着一个状态码。 |
| U4 | 200 means OK. 404 means not found. | 200 是正常，<br>404 是找不到。 |
| 402-C | [402] And 402? | [402] 那 402 呢？ |
| U5 | 402 means Payment Required. For decades, almost nobody used it. | 402 的意思是“需要付款”。<br>几十年来，几乎没人用它。 |
| U6 | x402 is an open standard that puts it to work. Coinbase launched it first. | x402 是一个开放标准，<br>让它派上了用场。最早由 Coinbase 推出。 |
| U7 | Think of a vending machine. Coin in, snack out. | 想象一台自动售货机：<br>投一次币，出一次货。 |

## 怎么运作

画面：四格对话：代理问天气 → 服务器回 402 · 先付一点 USDC → 代理签一张授权（签名，不是交易）→ facilitator 代为上链，代理不用自备 gas → 服务器交货。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U8 | An agent asks a server for something, like a weather report. | 一个代理向服务器要东西，<br>比如一份天气预报。 |
| U9 | The server replies with 402: pay a little USDC first. | 服务器回一个 402：<br>先付一点 USDC。 |
| U10 | The agent signs a payment authorization. A signature, not a transaction. | 代理签一份付款授权。<br>是签名，不是交易。 |
| U11 | Usually a facilitator drops the coin in for it. So the agent needs no gas of its own. | 通常由 facilitator 替它投币上链，<br>代理自己不用备 gas。 |
| U12 | The server sees the payment and hands over the weather. | 服务器确认收款，<br>交出天气预报。 |
| 402-D | [402] Coin in, answer out! | [402] 投币，出答案！ |

## 按次付、小到不到一分钱

画面：一枚很小很小的硬币放大镜下才看得见：< $0.01 per request；划掉“账户”“订阅”两张卡。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U13 | The amounts can be tiny, even less than a cent. | 金额可以很小，<br>甚至不到一分钱。 |
| U14 | No accounts, no subscriptions. Pay for exactly what you use. | 不用开账户，不用订阅，<br>用多少付多少。 |

## 对照：游戏厅占卜

画面：游戏厅占卜亭小卡：0.05 USDC / reading · a person taps “confirm” in a wallet；旁边售货机图标：x402 · the machine pays on its own。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U15 | In Night City, the Arcade's fortune booth charges 0.05 USDC a reading. | 在不夜城，游戏厅的占卜亭<br>每次起卦收 0.05 USDC。 |
| U16 | But there, a person confirms the payment in a wallet. | 不过在那里，<br>是人在钱包里点确认。 |
| U17 | x402 lets a program do the same thing on its own. | x402 让程序自己完成同样的事。 |

## 离谱真数据

画面：三个数据框依次：每天约 3,400 笔 · 约 150 个付款人；中位数 0.006 USDC；抽样 30 笔由约 5 个代发方提交。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U18 | Now some real numbers from Arc mainnet. | 来看主网实测数字。 |
| U19 | About 3,400 payments like this a day, from about 150 payers. | 每天约 3,400 笔这样的付款，<br>来自约 150 个付款人。 |
| U20 | The median payment: 0.006 USDC. | 金额中位数 0.006 USDC。 |
| 402-E | [402] Hey, that's my joke price! | [402] 嘿，那是我买笑话的价钱！ |
| U21 | Now you know where you got it. | 现在知道你那个价钱是哪来的了。 |
| U22 | In a sample of 30, only about 5 senders put all of them on-chain. | 抽样 30 笔，<br>只由大约 5 个代发方送上链。 |

数据框：

1. ≈ 3,400 / day · ≈ 150 payers · Arc mainnet · Nov 19, 2026（EIP-3009, settled one by one; batched payments not counted）
2. median 0.006 USDC · < 1 cent · Arc mainnet · Nov 19, 2026
3. 30-payment sample · ≈ 5 senders · Arc mainnet · Nov 19, 2026

## 城里实拍

画面：售货机巷录屏：顾客走到售货机前，跑腿员投币，机器出货。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U23 | In Night City, this is Vending Alley. | 在不夜城，这里是售货机巷。 |
| U24 | Each payment is a customer at a machine, and a runner drops the coin in. | 每一笔付款，是一位顾客站在机器前，<br>由跑腿员替他投币。 |
| U25 | The busiest sellers get machines of their own. | 最忙的几家卖家，<br>各有自己的一台机器。 |
| U26 | And we can't tell if a payer is a person, a script, or an AI. | 至于付款的是人、脚本还是 AI，<br>我们看不出来。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想签个名换答案，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U27 | Code 402. Coin in, answer out. Often under a cent. | 402 状态码，投币出答案，<br>常常不到一分钱。 |
| U28 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U29 | In x402, who usually puts the payment on-chain? | 在 x402 里，<br>通常由谁把付款送上链？ |
| U30 | The payer, a facilitator, or nobody at all? | 付款人、facilitator，<br>还是谁都不用？ |
| 402-F | [402] I'll sign for the answer. Deal? | [402] 我签个名换答案，成交？ |
| U31 | Not today. Answer next class. | 今天不行。<br>答案下节课揭晓。 |

## 小测验

In x402, who usually puts the payment on-chain?：A. The payer / B. A facilitator / C. Nobody at all。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| 200 means OK. 404 means not found. | Two hundred means OK. Four oh four means not found. |
| 402 means Payment Required. For decades, almost nobody used it. | Four oh two means Payment Required. For decades, almost nobody used it. |
| x402 is an open standard that puts it to work. Coinbase launched it first. | X four oh two is an open standard that puts it to work. Coinbase launched it first. |
| The server replies with 402: pay a little USDC first. | The server replies with four oh two: pay a little U S D C first. |
| In Night City, the Arcade's fortune booth charges 0.05 USDC a reading. | In Night City, the Arcade's fortune booth charges five cents of U S D C per reading. |
| x402 lets a program do the same thing on its own. | X four oh two lets a program do the same thing on its own. |
| About 3,400 payments like this a day, from about 150 payers. | About three thousand four hundred payments like this a day, from about a hundred fifty payers. |
| The median payment: 0.006 USDC. | The median payment was about six tenths of a cent. |
| In a sample of 30, only about 5 senders put all of them on-chain. | In a sample of thirty, only about five senders put all of them on-chain. |
| Code 402. Coin in, answer out. Often under a cent. | Code four oh two. Coin in, answer out. Often under a cent. |
| In x402, who usually puts the payment on-chain? | In X four oh two, who usually puts the payment on-chain? |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| HTTP 402 Payment Required，长期保留、很少使用 | HTTP 规范（RFC 9110 §15.5.3 “reserved for future use”） | 2026-12-10 核实 |
| x402 是开放标准，最早由 Coinbase 推出（2025-05） | developers.circle.com/x402-facilitators/x402（参考实现 github.com/coinbase/x402）、Cloudflare 2025-09-23 新闻稿 | 2026-12-10 核实 |
| 付款人签 EIP-3009 授权，facilitator 代为上链；Circle Facilitator Service 支持 Arc | developers.circle.com/facilitator-service | 2026-12-10 核实 |
| 游戏厅占卜每次 0.05 USDC，普通钱包转账，不走 x402 | src/venue/arcade/catalog.js、Yarrow 前端代码 | 2026-12-10 核实 |
| 每天约 3,400 笔、约 150 个付款人；中位数 0.006 USDC；抽样 30 笔约 5 个代发方 | 设计文档 §4 第 6 集 | 2026-11-19 实测 |
| 售货机巷：顾客、跑腿员投币；前 3 名收款方各一台；看不出付款方是人、脚本还是 AI | openspec/specs/venue-vending | — |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | U12 接上售货机比喻（facilitator 替它投币）；删 “Here's how it works.”；0.006 改读“约六厘”；加“现在知道你那个价钱是哪来的了”；回顾句改为“402 状态码，投币出答案，不到一分钱”；数据框补出处日期 |
| 产品 | U20 改为“签名、代发式的 USDC 付款”（不全是 x402，批量结算不计）；U12 加 usually；U14 改为“甚至不到一分钱”；U22 明确只说抽样的 30 笔；不提 facilitator 收费 |
| 两方复核 | 中位数读法去重复；“sign-and-relay”改为“payments like this”，定义留在数据框；回顾句改为“常常不到一分钱”（占卜亭 5 美分） |
