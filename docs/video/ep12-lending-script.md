# 第 12 集 · Borrowing without selling: on-chain lending · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 12 集。本文件由 `video/night-school/ep12-lending/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 413 词。

## 说明

- 统一比喻：一家规则全部公开、由代码执行的当铺。
- 开头 3 秒公布第 11 集答案 B（paymaster 替你付手续费）。
- 不点任何协议名；syrupUSDC 只说“另一家公司发行的生息代币，不是 Circle 发的”。
- 风险提示要明确：清算、利率浮动、合约和预言机风险；只展示链上数据，不构成借贷建议。
- 小测验答案 B（利用率越高，借款利率越高），放进第 13 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 超额抵押：先存抵押物，再借出比它价值少的 USDC | U3–U5 |
| 2. 存款人把 USDC 借给池子，赚利息 | U6 |
| 3. 利用率越高，借款利率越高 | U7–U8、U19–U21 |
| 4. 清算线：抵押物跌到一定程度被强制卖掉还债 | U9–U14 |
| 5. 风险提示 | U13–U15、U26 |

## 上节课答案

画面：上节课测验卡，B 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. A paymaster pays your fees. | 上节课答案：B。<br>paymaster 替你付手续费。 |

## 小 402 的傻问题

画面：402 抱着一枚比特币舍不得放手，旁边一张急用账单。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] I need cash, but I don't want to sell my bitcoin. I'm stuck! | [402] 我急着用钱，<br>又不想卖比特币，没辙了！ |
| U2 | Not stuck. You can borrow against it, at a pawnshop run by code. | 有辙。可以拿它做抵押借钱，<br>在一家由代码经营的当铺。 |

## 代码当铺

画面：当铺柜台：玻璃柜里锁着抵押物（cirBTC），柜台推出一叠 USDC；墙上贴着公开的规则表。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | Picture a pawnshop where every rule is posted on the wall, and code enforces them. | 想象一家当铺，所有规则都贴在墙上，<br>由代码执行。 |
| U4 | You lock up collateral first. Then you borrow USDC worth less than it. | 先锁进抵押物，<br>再借出比它价值低的 USDC。 |
| U5 | That's called overcollateralized. Every loan starts with more collateral than debt. | 这叫超额抵押：<br>每笔借款开始时，抵押物都比欠款多。 |

## 钱从哪来

画面：当铺后门：存款人把 USDC 存进金库，拿到利息票；金库水位表显示“利用率”。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-B | [402] But whose USDC am I borrowing? | [402] 那我借的是谁的 USDC？ |
| U6 | Depositors fill the pawnshop's cash pool with USDC, and earn interest from borrowers. | 存款人往当铺的现金池里存 USDC，<br>向借款人收利息。 |
| U7 | The share of the pool that's lent out is called utilization. | 池子里被借走的比例，<br>叫利用率。 |
| U8 | In most markets, the higher the utilization, the higher the borrowing rate. Scarce money costs more. | 大多数市场里，利用率越高，借款利率越高。<br>钱越紧，越贵。 |

## 清算线

画面：一根温度计式的刻度：抵押物价格往下跌，借款比例往上爬，碰到红色的清算线，抵押物被拍卖还债。 算例画面标“示例”。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U9 | Now the scary part. Every market has a liquidation line. | 接下来是吓人的部分：<br>每个市场都有一条清算线。 |
| U10 | Unlike a real pawnshop, there's no deadline. The price, and the interest that builds up, decide. | 和真当铺不同，这里没有期限，<br>价格和不断累积的利息说了算。 |
| U11 | If your collateral's price falls, your loan becomes a bigger share of it. | 抵押物价格一跌，<br>借款占它的比例就变大。 |
| U12 | Say you borrow 70 dollars against 100 dollars of cirBTC. If it drops about 19%, you hit an 86% line. | 比如用 100 美元的 cirBTC 借 70 美元，<br>它跌约 19%，就碰到 86% 的清算线。 |
| U13 | Cross the line, and a liquidator repays your debt and takes your collateral, plus a bonus. | 越过清算线，清算人替你还债，<br>拿走你的抵押物，还要多拿一笔奖励。 |
| 402-C | [402] My bitcoin, gone?! | [402] 我的比特币，没了？！ |
| U14 | Some of it, maybe all of it. So stay well below the line. | 可能是一部分，也可能是全部。<br>所以要离那条线远一点。 |
| U15 | Rates can change any time. Prices come from oracles, and code can have bugs. Those are risks too. | 利率随时会变。价格来自预言机，代码也可能有漏洞，<br>这些都是风险。 |

## 离谱真数据

画面：三个市场的卡片并排：cirBTC 市场（存款约 1.94 亿、借款约 6,966 万、利用率 36%、清算线 86%）；syrupUSDC 市场（利用率 90%、清算线 91.5%）；WETH 市场（利用率 76%、清算线 86%）。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U16 | Now some real numbers from Arc mainnet, over about two hours. | 来看主网实测，<br>大约两个小时的数据。 |
| U17 | In that window, we saw three markets. All of them lend out USDC. | 这段时间里，我们看到 3 个市场，<br>借出去的都是 USDC。 |
| U18 | The biggest takes cirBTC as collateral. Lenders put in about 194 million USDC. About 70 million was borrowed. | 最大的一个拿 cirBTC 作抵押。<br>出借人存入约 1.94 亿 USDC，借出约 7,000 万。 |
| U19 | So about a third of that money is lent out. | 也就是说，这些钱约三分之一借出去了。 |
| U20 | Another takes syrupUSDC. That's a yield token from another company, not Circle. | 另一个拿 syrupUSDC 作抵押，<br>这是另一家公司发的生息代币，不是 Circle 发的。 |
| U21 | Ninety percent of its USDC is lent out. Money there is tight. | 那里九成的 USDC 都借出去了，<br>钱很紧。 |
| U22 | Accounts made about 15 moves an hour on these markets. | 这些市场上，<br>账户每小时约操作 15 次。 |

数据框：

1. cirBTC market · ≈ 194M USDC deposited · ≈ 69.66M borrowed · 36% utilization | liquidation line 86% · Arc mainnet · Dec 9, 2026
2. syrupUSDC market · 90% utilization | liquidation line 91.5% · Arc mainnet · Dec 9, 2026
3. WETH market · 76% utilization | liquidation line 86% · Arc mainnet · Dec 9, 2026
4. ≈ 15 user actions / hour · interest accruals not counted · Arc mainnet · Dec 9, 2026

## 城里实拍

画面：借贷行录屏：存款、借款、还款、抵押进出各有一个窗口；清算时警示灯亮。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U23 | In Night City, this is the Lending Hall. | 在不夜城，这里是借贷行。 |
| U24 | Each market has a counter. Deposits, loans, repayments and collateral all play out there. | 每个市场一个柜台，<br>存款、借款、还款、抵押进出都在那里上演。 |
| U25 | A liquidation sets off the alarm. | 一旦清算，警示灯就会亮。 |
| U26 | It only shows on-chain data. None of this is lending advice. | 这里只展示链上数据，<br>不构成任何借贷建议。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想拿测验卡作抵押借答案，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U27 | Lock collateral, borrow less. Depositors earn interest. Watch the liquidation line. | 锁进抵押物，借得比它少。<br>存款人赚利息。盯紧清算线。 |
| U28 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U29 | When a pool's utilization goes up, what happens to the borrowing rate? | 池子的利用率上升时，<br>借款利率会怎样？ |
| U30 | It goes down, it goes up, or it stays the same? | 下降、上升，<br>还是不变？ |
| 402-D | [402] Can I borrow the answer? I'll pay it back! | [402] 答案能借我吗？我会还的！ |
| U31 | No collateral, no loan. Answer next class. | 没有抵押，不借。<br>答案下节课揭晓。 |

## 小测验

When a pool's utilization goes up, what happens to the borrowing rate?：A. It goes down / B. It goes up / C. It stays the same。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| You lock up collateral first. Then you borrow USDC worth less than it. | You lock up collateral first. Then you borrow U S D C worth less than it. |
| That's called overcollateralized. Every loan starts with more collateral than debt. | That's called over collateralized. Every loan starts with more collateral than debt. |
| Depositors fill the pawnshop's cash pool with USDC, and earn interest from borrowers. | Depositors fill the pawnshop's cash pool with U S D C, and earn interest from borrowers. |
| Say you borrow 70 dollars against 100 dollars of cirBTC. If it drops about 19%, you hit an 86% line. | Say you borrow seventy dollars against a hundred dollars of sir B T C. If it drops about nineteen percent, you hit an eighty-six percent line. |
| In that window, we saw three markets. All of them lend out USDC. | In that window, we saw three markets. All of them lend out U S D C. |
| The biggest takes cirBTC as collateral. Lenders put in about 194 million USDC. About 70 million was borrowed. | The biggest takes sir B T C as collateral. Lenders put in about a hundred ninety-four million U S D C. About seventy million was borrowed. |
| Another takes syrupUSDC. That's a yield token from another company, not Circle. | Another takes syrup U S D C. That's a yield token from another company, not Circle. |
| Ninety percent of its USDC is lent out. Money there is tight. | Ninety percent of its U S D C is lent out. Money there is tight. |
| Accounts made about 15 moves an hour on these markets. | Accounts made about fifteen moves an hour on these markets. |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| 借贷行读取的借贷市场合约（Morpho 式独立市场）；片中不点协议名 | openspec/specs/venue-lending；circle.com/blog（Digital asset-backed borrowing in Circle Mint） | 2026-12-10 核实 |
| cirBTC 市场清算线 86% | circle.com/blog；借贷行实测 | 2026-12-10 核实 |
| syrupUSDC 由另一家公司（Maple Finance）发行，与 Circle 无隶属关系，不由 USDC 支持 | docs.maple.finance FAQ | 2026-12-10 核实 |
| 超额抵押、利用率与利率、清算与罚金 | 通用借贷市场机制；片中只作说明和风险提示 | — |
| 3 个市场、借出均为 USDC；cirBTC 市场存款约 1.94 亿、借款约 6,966 万、利用率 36%、清算线 86%；syrupUSDC 利用率 90%、清算线 91.5%；WETH 利用率 76%、清算线 86%；用户操作约每小时 15 笔 | 设计文档 §4 第 12 集 | 2026-12-09 实测（约 2 小时） |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | 补利率、合约、预言机风险；利用率和清算线分开讲，数据框单列清算线；U15、U17 拆句；加“没有期限，价格说了算”、清算算例（示例）、“当铺的现金池”；U18 改“操作” |
| 产品 | U5 改“每笔借款开始时抵押物比欠款多”；清算可能是全部；1.94 亿明确是出借人存入的 USDC；风险加预言机与代码；U8 加“大多数市场”；清算改为清算人还债拿抵押加奖励；“这段时间里”看到 3 个市场；people 改 accounts；城里改“每个市场一个柜台” |
| 两方复核 | U10 补“累积的利息”；U18 拆成三句 |
