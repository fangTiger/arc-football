# 第 9 集 · No trader? How a DEX works · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 9 集。本文件由 `video/night-school/ep09-dex/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 374 词。

## 说明

- 统一比喻：夜市里的自动摊位，摊上摆两种货，按货的多少自动定价；有人给摊位进货，赚一点抽成。
- 开头 3 秒公布第 8 集答案 B（双方都交付后才结算）。
- 三个场所对应三个环节：夜市（逐笔成交）、流动性码头（进货撤货）、交易所（行情大屏）。
- 不点任何协议或品牌名；做市有风险，不构成投资建议。
- 小测验答案 B（往池子存币赚的是交易手续费分成），放进第 10 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 交易池：两种币放在一个池子里，按公式自动报价 | U3–U5 |
| 2. 成交（swap）：放进一种币，拿走另一种 | U6–U7 |
| 3. 流动性：存币做市赚手续费，也可以撤出 | U8–U13 |
| 4. 行情：所有池子的成交汇总起来就是价格、涨跌和成交额 | U14–U15 |
| 5. 新交易池会不断上线 | U16、U21 |
| （加）做市有风险，不构成投资建议 | U12–U13 |

## 上节课答案

画面：上节课测验卡，B 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. Only when both sides have paid in. | 上节课答案：B。<br>双方都交付后才结算。 |

## 小 402 的傻问题

画面：小 402 站在空荡荡的交易台前，四处找人；台上只有一个亮着的自动摊位。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] No traders, no bank. Who's going to trade with me? | [402] 没有交易员，也没有银行，<br>谁来跟我成交？ |
| U2 | A machine can. Welcome to the night market. | 机器可以。<br>欢迎来到夜市。 |

## 自动摊位 = 交易池

画面：夜市摊位：摊上两筐货（左 USDC 蓝币、右 cirBTC 橙币），头顶价签随两筐多少自动变化。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | Picture a self-serve stall with two baskets of goods. | 想象一个自助摊位，<br>摆着两筐货。 |
| U4 | On-chain, that stall is a pool. Two coins sit in it together. | 在链上，这个摊位叫交易池，<br>两种币放在一起。 |
| U5 | Nobody sets the price by hand. A formula does it, and every trade moves the price. | 没人手动定价。<br>池子按公式自动报价，每笔成交都会推动价格。 |

## 成交

画面：402 往摊上放一把 USDC，拿走一些 cirBTC；USDC 筐变满、cirBTC 筐变浅，价签往上跳。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U6 | A trade, or swap, is simple. Put one coin in, take the other out. | 成交，也叫 swap，很简单：<br>放进一种币，拿走另一种。 |
| 402-B | [402] So the stall never sleeps! | [402] 所以这个摊位从不打烊！ |
| U7 | Take out a lot of one coin, and its price climbs. A big order even pushes up its own price. | 某种币被拿走得多就变贵，<br>大单连自己的成交价都会推高。 |

## 流动性：给摊位进货

画面：一位供货人推着两箱货给摊位进货，换到一张收据；之后每笔成交掉下一点小费进他口袋；他也能拿收据撤货。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U8 | And anyone can stock the stall. | 而且谁都可以给摊位进货。 |
| U9 | You deposit both coins into the pool. That's called adding liquidity. | 你把两种币一起存进池子，<br>这叫“添加流动性”。 |
| U10 | Every trade pays a small fee, and the people whose coins were used share it. | 每笔成交付一点手续费，<br>由被用到的那些币的主人分。 |
| U11 | You can take your coins back out later. | 以后也能把币撤出来。 |
| U12 | But if prices move, you get back a different mix. It can be worth less than if you'd just held. | 不过价格一变，撤出的组合就不同，<br>价值可能还不如一直拿着。 |
| U13 | So it's not free money. And this isn't investment advice. | 所以这不是白捡的钱，<br>也不构成投资建议。 |

## 行情

画面：很多摊位的成交火花汇成一块行情大屏：价格、涨跌、成交额；角落里一个新摊位刚支起来。 小字 priced in USDC or EURC；不说 today / 24h。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U14 | Now add up every trade across every pool. | 把所有池子的每一笔成交加起来。 |
| U15 | That gives you the market: prices, ups and downs, and trading volume. | 就得到了行情：<br>价格、涨跌和成交额。 |
| U16 | And new pools keep opening, like new stalls setting up for the night. | 新的交易池还在不断上线，<br>就像夜里不断有新摊位支起来。 |

## 离谱真数据

画面：数据框依次：约每分钟 135 笔成交、分布在 59 个池子；最热 cirBTC/USDC，费率 0.01%；新池约每小时 16 个；加减流动性约每分钟 2 次。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U17 | Now some real numbers from Arc mainnet. | 来看主网实测数字。 |
| U18 | In our sample, about 135 trades a minute, spread across 59 pools. | 抽样里，每分钟约 135 笔成交，<br>分布在 59 个池子里。 |
| U19 | The busiest pool was cirBTC and USDC. cirBTC is a token that stands for bitcoin on Arc. | 最热的池子是 cirBTC 对 USDC。<br>cirBTC 是在 Arc 上代表比特币的代币。 |
| U20 | Its fee was just 0.01%. That's one cent on a hundred-dollar trade. | 费率只有 0.01%，<br>相当于 100 美元的交易只收 1 美分。 |
| 402-C | [402] Wait, 135 trades every minute? | [402] 等等，每分钟 135 笔？ |
| U21 | Every minute. And about 16 new pools opened every hour. | 每分钟。<br>而且每小时还新开约 16 个池子。 |
| U22 | Liquidity moved in or out about twice a minute. | 流动性每分钟进出约 2 次。 |

数据框：

1. ≈ 135 trades / min · 59 pools · sample · Arc mainnet · Dec 4, 2026
2. busiest pool: cirBTC/USDC · fee 0.01% · Arc mainnet · Dec 4, 2026
3. ≈ 16 new pools / hour · Arc mainnet · Dec 8, 2026
4. ≈ 2 liquidity changes / min · Arc mainnet · Dec 8, 2026

## 城里实拍

画面：三段录屏接力：夜市（摊位火花）→ 流动性码头（货箱进出）→ 交易所（行情大屏）。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U23 | In Night City, each trade is a spark at a stall in the Night Bazaar. | 在不夜城，每笔成交是夜市摊位上的一颗火花。 |
| U24 | Liquidity comes and goes as crates at the Liquidity Dock. | 流动性的进出，<br>是流动性码头上的货箱。 |
| U25 | Crates in, someone stocked a stall. Crates out, someone took some stock back. | 货箱进来，是有人进货；<br>货箱出去，是有人撤回了一部分货。 |
| U26 | And the Exchange puts the busiest pairs on the big board. | 交易所把最热的交易对放上大屏。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想在摊上进货换答案，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U27 | A pool prices itself. Swap one coin for another. Anyone can stock the stall. | 池子自动报价，一种币换另一种，<br>谁都能给摊位进货。 |
| U28 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U29 | When you add liquidity to a pool, what can you earn? | 往池子里添加流动性，<br>你能赚到什么？ |
| U30 | Bank interest, a share of trading fees, or free coins? | 银行利息、交易手续费分成，<br>还是免费的币？ |
| 402-D | [402] I'll stock the stall with my guesses! | [402] 我拿我的猜测给摊位进货！ |
| U31 | Guesses aren't coins. Answer next class. | 猜测可不算币。<br>答案下节课揭晓。 |

## 小测验

When you add liquidity to a pool, what can you earn?：A. Bank interest / B. A share of trading fees / C. Free coins。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| In our sample, about 135 trades a minute, spread across 59 pools. | In our sample, about a hundred thirty-five trades a minute, spread across fifty-nine pools. |
| The busiest pool was cirBTC and USDC. cirBTC is a token that stands for bitcoin on Arc. | The busiest pool was sir B T C and U S D C. Sir B T C is a token that stands for bitcoin on Arc. |
| Its fee was just 0.01%. That's one cent on a hundred-dollar trade. | Its fee was just one hundredth of a percent. That's one cent on a hundred-dollar trade. |
| Every minute. And about 16 new pools opened every hour. | Every minute. And about sixteen new pools opened every hour. |
| Liquidity moved in or out about twice a minute. | Liquidity moved in or out about twice a minute. |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| 交易池、swap、添加 / 撤出流动性、新池上线的事件口径 | openspec/specs/venue-bazaar、venue-dock、venue-exchange | — |
| 做市手续费分成；价格变动后撤出组合可能不同（无常损失） | 通用 AMM 机制；片中只作风险提示，不构成投资建议 | — |
| 约每分钟 135 笔成交、59 个池子；最热 cirBTC/USDC，费率 0.01% | 设计文档 §4 第 9 集 | 2026-12-04 实测 |
| 新池约每小时 16 个；加减流动性约每分钟 2 次 | 设计文档 §4 第 9 集 | 2026-12-08 实测 |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | 回顾句去掉“分手续费”免泄露；U8 改陈述；U11 拆句讲清风险；402“从不打烊”挪到 swap 第一句后；加 0.01% 换算、cirBTC 是什么、码头货箱进出 |
| 产品 | U5 改为“按公式自动报价，每笔成交都推动价格”（v3/v4 不按总余额）；风险说到“价值可能不如一直拿着”；U23 改“最热的交易对”；U10 改“被用到的币的主人分”；U7 补大单冲击；U18 改“最热的池子”；U17 加“抽样”；大屏小字计价单位，不说 24h |
| 两方复核 | U5、U7 缩短拆句；码头“有人撤回了一部分货”（可部分撤出） |
