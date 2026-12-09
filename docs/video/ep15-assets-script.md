# 第 15 集 · Bitcoin on Arc, and NFTs beyond pictures · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 15 集。本文件由 `video/night-school/ep15-assets/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 441 词。

## 说明

- 统一比喻：cirBTC 是比特币的提货单；NFT 是每张号码都不同的门票。
- 开头 3 秒公布第 14 集答案 A（可升级代理升级后地址不变）。
- cirBTC 储备说法只用 Circle 公开材料，并说明“提货单的价值取决于托管”。
- 城里两段：金店（cirBTC）、画廊（NFT，画是本地生成的）。只展示链上数据，不构成投资建议。
- 小测验答案 B（代理人身份证也是 NFT），放进第 16 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. cirBTC：Arc 上代表比特币的代币 | U3–U10 |
| 2. 价格来自交易池，还能作借贷抵押物 | U11–U13 |
| 3. NFT：每一个都独一无二（ERC-721） | U14–U17 |
| 4. 不只是图片：代理人身份证、做市头寸也是 NFT | U18–U19、U23 |

## 上节课答案

画面：上节课测验卡，A 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: A. An upgraded proxy keeps its address. | 上节课答案：A。<br>代理合约升级后，地址不变。 |

## 小 402 的傻问题

画面：402 一手抱着比特币、一手举着一幅画框。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] Bitcoin can only live on the Bitcoin chain. And an NFT is just a picture. Right? | [402] 比特币只能待在比特币链上；<br>NFT 就是一张图。对吧？ |
| U2 | Two myths in one breath. One at a time. | 一口气两个误会。<br>一个一个来。 |

## 比特币的提货单

画面：金库里锁着真比特币；柜台递出一张写着 cirBTC 的提货单，提货单在 Arc 上飞来飞去。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | First, bitcoin on Arc. cirBTC is a token on Arc that stands for bitcoin, one for one. | 先说 Arc 上的比特币：<br>cirBTC 是 Arc 上代表比特币的代币，一比一。 |
| U4 | Think of a claim ticket. The real bitcoin sits in custody. The ticket moves on Arc. | 把它想成提货单：<br>真比特币锁在托管处，提货单在 Arc 上流转。 |
| U5 | Just like the claim ticket from lesson four. That's why custody matters. | 就是第 4 课说的那种提货单，<br>所以托管才要紧。 |
| U6 | Only approved institutions can trade the ticket back for bitcoin with Circle. | 只有获批的机构，<br>才能拿提货单找 Circle 换回比特币。 |
| U7 | It's issued by Circle's Bermuda company, and the bitcoin is held by Circle National Trust. | 它由 Circle 在百慕大的公司发行，<br>比特币由 Circle National Trust 托管。 |
| U8 | Reserve data is published on-chain, so anyone can check it. | 储备数据公开在链上，<br>谁都能查。 |
| 402-B | [402] So the ticket is only as good as the vault? | [402] 那提货单好不好使，<br>全看金库？ |
| U9 | Exactly. That's the trust you take on. | 没错，<br>这就是你要承担的信任。 |
| U10 | Proof of reserves helps, but it isn't the whole picture. | 储备证明有帮助，<br>但不是全部。 |

## 提货单怎么用

画面：提货单走进第 9 集的夜市摊位（池子定价），又被锁进第 12 集的当铺柜台（抵押）。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U11 | Meanwhile, the ticket gets put to work. | 与此同时，<br>提货单在链上是能干活的。 |
| U12 | On Arc, its market price shows up in pool trades, like the stalls from lesson nine. | 在 Arc 上，它的市场价体现在池子成交里，<br>就像第 9 课的摊位。 |
| U13 | And it can be locked up as collateral, like the pawnshop from lesson twelve. | 它还能锁进去当抵押物，<br>就像第 12 课的当铺。 |

## 号码各不相同的门票

画面：一排门票，每张号码不同；画只是印在票面上的图案。旁边两张特殊门票：代理人身份证、做市头寸。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U14 | Now NFTs. Think of tickets where every number is different. | 再说 NFT：<br>想象一叠门票，每张号码都不同。 |
| U15 | Every cirBTC ticket is the same. NFTs are not. | 每张 cirBTC 提货单都一样，<br>NFT 不是。 |
| U16 | An NFT is a token where each one is unique. The common standard is ERC-721. | NFT 是每一个都独一无二的代币，<br>常见标准是 ERC-721。 |
| U17 | The picture is often stored elsewhere, and the ticket just points to it. | 图片往往存在别处，<br>门票只是指向它。 |
| U18 | On Arc, an agent's ID card from lesson seven is an NFT. | 在 Arc 上，第 7 课讲的代理人身份证<br>就是 NFT。 |
| U19 | In the pools from lesson nine, a liquidity position is an NFT too. Your share of a stall gets its own ticket. | 第 9 课那种池子里，做市头寸也是 NFT：<br>你在摊位里的那一份，有自己的一张票。 |

## 离谱真数据

画面：数据框：cirBTC 每分钟约 51 笔；2 小时 234 个 NFT 铸造的拆分（身份 60、头寸 42、其他 132）；一个系列占大头。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U20 | Now some real numbers from Arc mainnet. | 来看主网实测。 |
| U21 | In the hour we measured, cirBTC logged about 51 transfers a minute. That counts pool trades and routing hops. | 我们测的那一小时里，cirBTC 约每分钟 51 条转账记录，<br>含池子成交和中转。 |
| U22 | In two hours, 234 NFTs were minted. | 两小时里，<br>铸造了 234 个 NFT。 |
| U23 | 60 were agent IDs, and 42 were pool positions. | 其中 60 个是代理人身份证，<br>42 个是做市头寸。 |
| U24 | That leaves about one a minute for everything else. One collection made most of those. | 剩下的约每分钟一个，<br>大部分出自同一个系列。 |

数据框：

1. cirBTC · ≈ 51 transfer records / min (incl. pool trades & routing hops) · Arc mainnet · 1 h on Dec 10, 2026
2. 234 ERC-721 mints in 2 h · 60 agent IDs · 42 pool positions · 132 other · Arc mainnet · Dec 10, 2026
3. other mints ≈ 1 / min · 11 collections · one made 115 · Arc mainnet · Dec 10, 2026

## 城里实拍

画面：先金店录屏：铸造码金条、销毁熔金条、金价牌翻页；再画廊录屏：策展人挂新画。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U25 | In Night City, cirBTC lives at the Gold Counter. | 在不夜城，cirBTC 住在金店。 |
| U26 | Each mint stacks a gold bar. Each burn melts one. Pool trades move the gold price. | 每次铸造码一根金条，每次销毁熔掉一根，<br>池子里的成交推动金价。 |
| U27 | Other NFTs go to the Gallery. Each new mint gets hung on the wall. | 其他 NFT 去画廊：<br>每铸一个，就挂一幅新画。 |
| U28 | The city paints its own pictures, not the real NFT images. None of this is investment advice. | 画是城里自己画的，不是 NFT 的真实图片。<br>这里不构成任何投资建议。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想铸一张写着“正确”的门票，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U29 | cirBTC is a claim ticket for bitcoin. NFTs are tickets with unique numbers. | cirBTC 是比特币的提货单；<br>NFT 是号码各不相同的门票。 |
| U30 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U31 | On Arc, which of these is also an NFT? | 在 Arc 上，<br>下面哪个也是 NFT？ |
| U32 | A USDC payment, an agent's ID, or a gas fee? | 一笔 USDC 付款、代理人身份证，<br>还是一笔手续费？ |
| 402-C | [402] Mint me a ticket that says Correct! | [402] 给我铸一张写着“正确”的票！ |
| U33 | Numbered, yes. Correct, not yet. Answer next class. | 号码可以有，正确还不一定。<br>答案下节课揭晓。 |

## 小测验

On Arc, which of these is also an NFT?：A. A USDC payment / B. An agent's ID / C. A gas fee。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| First, bitcoin on Arc. cirBTC is a token on Arc that stands for bitcoin, one for one. | First, bitcoin on Arc. Sir B T C is a token on Arc that stands for bitcoin, one for one. |
| Every cirBTC ticket is the same. NFTs are not. | Every sir B T C ticket is the same. N F Ts are not. |
| An NFT is a token where each one is unique. The common standard is ERC-721. | An N F T is a token where each one is unique. The common standard is E R C seven twenty-one. |
| On Arc, an agent's ID card from lesson seven is an NFT. | On Arc, an agent's ID card from lesson seven is an N F T. |
| In the pools from lesson nine, a liquidity position is an NFT too. Your share of a stall gets its own ticket. | In the pools from lesson nine, a liquidity position is an N F T too. Your share of a stall gets its own ticket. |
| In the hour we measured, cirBTC logged about 51 transfers a minute. That counts pool trades and routing hops. | In the hour we measured, sir B T C logged about fifty-one transfers a minute. That counts pool trades and routing hops. |
| In two hours, 234 NFTs were minted. | In two hours, two hundred thirty-four N F Ts were minted. |
| 60 were agent IDs, and 42 were pool positions. | Sixty were agent IDs, and forty-two were pool positions. |
| In Night City, cirBTC lives at the Gold Counter. | In Night City, sir B T C lives at the Gold Counter. |
| Other NFTs go to the Gallery. Each new mint gets hung on the wall. | Other N F Ts go to the Gallery. Each new mint gets hung on the wall. |
| The city paints its own pictures, not the real NFT images. None of this is investment advice. | The city paints its own pictures, not the real N F T images. None of this is investment advice. |
| cirBTC is a claim ticket for bitcoin. NFTs are tickets with unique numbers. | Sir B T C is a claim ticket for bitcoin. N F Ts are tickets with unique numbers. |
| On Arc, which of these is also an NFT? | On Arc, which of these is also an N F T? |
| A USDC payment, an agent's ID, or a gas fee? | A U S D C payment, an agent's I D, or a gas fee? |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| cirBTC 由 Circle International Bermuda Limited 发行，1:1 原生 BTC 支持，Circle National Trust 托管，Chainlink Proof of Reserve 上链公开 | circle.com/cirbtc；Circle 博客 cirBTC: a clearer reserve standard for wrapped BTC | 2026-12-10 核实 |
| 金价来自 cirBTC/USDC 池子最近成交；铸造码金条、销毁熔金条 | openspec/specs/venue-gold | — |
| cirBTC 是借贷市场抵押物 | 第 12 集；circle.com/blog Digital asset-backed borrowing | 2026-12-10 |
| NFT（ERC-721）；ERC-8004 身份为 NFT；v4 做市头寸为 NFT | ERC-721；第 7 集核实；v4 头寸管理器 0x6049… | — |
| cirBTC 1 小时 3,060 笔转账（约 51/分钟）；2 小时 ERC-721 铸造 234（身份 60、头寸 42、其他 132，11 个系列，最大一个 115） | 主网 RPC 只读探测 | 2026-12-10 |
| 画廊画作为本地生成，非真实图片 | openspec/specs/venue-gallery | — |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | 回扣第 4 课提货单、点出托管；U20、U22 拆句；画廊说明改“不是 NFT 的真实图片”；加同质/非同质对比句；“我们测的那一小时”；U2 缩短 |
| 产品 | 加“只有获批机构能找 Circle 换回比特币”；价格改“市场价体现在池子成交里”；51 改“转账记录，含池子成交和中转”；加“储备证明不是全部”；画廊改“其他 NFT”；图片存在别处；头寸限定第 9 课那种池子 |
| 两方复核 | U21 拆句；U15 缩短为“NFT 不是”；U5 去掉开头的 Yes |
