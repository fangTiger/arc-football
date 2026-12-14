# 第 1 集 · What is Arc? · 口播稿与字幕稿（第 3 版 · 评审通过）

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 1 集；制作前核实结果已写回设计文档（2026-12-09）。
> 旁白：U 老师（晓辰音色，英文，语速比第 1 版稍快）。小 402 不配音，只出气泡字和“哔哔”音效。
> 字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。小 402 的气泡也进两份字幕，前面标 `[402]`。
> 篇幅：旁白 40 句，约 345 词，加 5 个气泡停顿，预计约 155–170 秒（作者已同意可以超过 150 秒，上限 180 秒）。
> 第 3 版：导演评审、Arc 产品评审两轮意见都已采纳，两方均确认通过（2026-12-10），修改对照见文末。

## 统一比喻

全片只用一套比喻：**Arc = 一条高速；手续费 = 过路费，用 USDC 交；区块 = 高速上的大巴；验证者 = 轮流开车的司机**。第二站旁白就点明“每个块像一辆大巴，每半秒发一班”，第四站“座位大多空着”，数据段“空座多得是”，前后呼应。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. Circle 推出的一层公链，兼容 EVM | U2、U3 |
| 2. 手续费用 USDC 付，不用买波动代币；实测基础费长期不变 | U1、U4–U5、U7–U10、U23、U29–U30 |
| 3. 出块快，约每 0.5 秒一块 | U12、U31 |
| 4. 许可制验证者轮流出块 | U15–U19、U25–U26 |
| 5. 链上很空闲，区块平均只用约 2% 容量，不拥堵 | U21–U23、U27–U28 |
| （加）最终确认不到 1 秒、不可回滚 | U13–U14 |
| （加）官方设计目标：正常负载下一笔代币转账约 0.1 美分 | U10 |

## 一、小 402 的傻问题（hook）

画面：第 0 帧小 402（confused）已站在画面右侧，0.3 秒弹出气泡，头顶一条忽上忽下的币价折线。U1 时镜头推近到它手里那枚币，U 老师从左侧弹跳入场。

| # | 英文（画面字幕 / text） | 中文字幕 |
|---|---|---|
| 402-A | [402] First day on Arc! Which coin do I buy for fees? | [402] 第一天上 Arc！付手续费要先买哪种币？ |
| 402-B | [402] You know, the one that goes up and down? | [402] 就是那种忽涨忽跌的？ |
| U1 | Good news, 402. The USDC in your hand pays the fees. | 好消息，402：<br>你手里的 USDC 就能付。 |

## 二、一句话 + 比喻（intro）

画面：LESSON 1 · WHAT IS ARC? 标题落下；白卡 “Arc · open Layer-1 by Circle · EVM-compatible”；然后转成夜间高速和收费站，价目牌写 “TOLL · USDC”。

| # | 英文 | 中文字幕 |
|---|---|---|
| U2 | Arc is an open Layer-1 blockchain built by Circle, the company behind USDC. | Arc 是一条开放的一层公链，<br>出自 USDC 的发行方 Circle。 |
| U3 | It's EVM-compatible, so it speaks the same language as Ethereum. | 它兼容 EVM，<br>和以太坊说同一种“语言”。 |
| U4 | Think of it as a highway where every toll is paid in dollars. | 可以把它想成<br>一条过路费收美元的高速。 |
| U5 | The booth takes USDC, so the price is easy to predict. | 收费站收 USDC，<br>价格心里有数。 |

## 三、怎么运作（四段）

### First, the toll

画面：左卡 “MOST CHAINS · fee in a volatile token”，折线乱跳；右卡 “ARC · fee in USDC”，一条平线。说到 “a tenth of a cent” 时出虚线数据框。

| # | 英文 | 中文字幕 |
|---|---|---|
| U6 | First, the toll. | 先说过路费。 |
| U7 | On most chains, you pay fees in a volatile token, like ETH. | 大多数链的手续费，<br>要用会涨跌的币付，比如 ETH。 |
| U8 | When that token swings, your fee swings too. | 币价一晃，<br>手续费跟着晃。 |
| U9 | On Arc, you pay in USDC. A fee is just dollars. | 在 Arc 上用 USDC 付，<br>手续费就是美元。 |
| U10 | Arc's target is about a tenth of a cent per token transfer, under normal load. | 官方目标：正常负载下，<br>一笔代币转账约 0.1 美分。 |

数据框：`≈ $0.001` / design target per ERC-20 transfer, normal load / Arc docs · checked Dec 9, 2026

### Next, speed

画面：高速上每半秒发出一辆大巴，开过终点线盖上 “FINAL” 章。402-C 时小 402 把币扔错了车道，接着死机冒烟（crash），配“哔——”。

| # | 英文 | 中文字幕 |
|---|---|---|
| U11 | Next, speed. | 再说速度。 |
| U12 | Each block is like a bus. A new one leaves roughly every half second. | 每个块就像一辆大巴，<br>大约每半秒发一班。 |
| U13 | Payments are final in under a second. | 付款不到 1 秒<br>就最终确认。 |
| 402-C | [402] Oops, wrong address! Ctrl+Z? | [402] 哎呀转错了！能撤销吗？ |
| U14 | Final means final. No undo button. | 确认就是确认，<br>没有撤销键。 |

### Then, who drives

画面：一圈司机座位（呼应议事厅），方向盘按顺序在座位间传递；座位只写地址缩写，不写机构名。小 402 举着币挤到方向盘前，被轻轻弹回。

| # | 英文 | 中文字幕 |
|---|---|---|
| U15 | Then, who drives. | 接着，谁来开车。 |
| U16 | Anyone can use Arc, but not just anyone builds blocks. | 谁都能用 Arc，<br>但不是谁都能出块。 |
| U17 | Validators are approved in advance. They're selected institutions with known identities. | 验证者要事先批准，<br>是经过挑选、身份公开的机构。 |
| U18 | They take turns proposing the next block. | 它们轮流提议下一个块。 |
| 402-D | [402] Can I buy a turn for 0.006 USDC? | [402] 给 0.006 USDC，能买个出块名额吗？ |
| U19 | Nope. Turns rotate. They're not for sale. | 不行。出块轮流来，<br>不卖。 |

### Last, traffic

画面：大巴座位格几乎全空，只亮一两格；回到第一段那块价目牌，指针贴在 “20 gwei · MIN”。

| # | 英文 | 中文字幕 |
|---|---|---|
| U20 | Last, traffic. | 最后说路况。 |
| U21 | Each bus has plenty of seats. | 每辆大巴座位很多。 |
| U22 | Lately, most of those seats ride empty. | 最近这些座位<br>大多空着。 |
| U23 | So for now, no jams, and the toll stays low. | 所以眼下不堵车，<br>过路费也很低。 |

## 四、离谱真数据（data）

画面：标题 “REAL NUMBERS · ARC MAINNET”。一镜只放一个虚线数据框，每个约 5 秒，先框再数字再结论。

| # | 英文 | 中文字幕 |
|---|---|---|
| U24 | Now some real numbers from Arc mainnet. | 来看几个主网实测数字。 |
| U25 | We sampled thirty blocks and found fifteen different proposers. | 抽了 30 个块，<br>出现 15 个不同的提议者。 |
| U26 | Each one made exactly two. Neater than a school timetable. | 每个恰好出 2 块，<br>比课表还整齐。 |
| U27 | The average block was just one point nine percent full. | 区块平均<br>只装了 1.9%。 |
| U28 | Even the busiest was only twenty-three percent. Plenty of empty seats. | 最满的也才 23%，<br>空座多得是。 |
| U29 | Across two hundred blocks, the base fee never left twenty gwei. | 连续 200 个块，<br>基础费一直是 20 gwei。 |
| U30 | That's the protocol's minimum. The toll is lying on the floor. | 这是协议规定的最低值，<br>过路费躺在了地板上。 |
| U31 | We measured about two blocks a second, close to the docs' half-second figure. | 实测每秒约 2 块，<br>和文档写的 0.5 秒相近。 |

数据框文字（每个都带来源和日期）：

1. `15 × 2` / 30 blocks in this sample, 15 proposers, 2 blocks each / Arc mainnet · Dec 9, 2026
2. `1.9%` / average block fullness, busiest 23% / Arc mainnet · Dec 4, 2026
3. `20 gwei` / base fee across 200 blocks = protocol minimum / gwei here = billionths of a USDC / Arc mainnet · Dec 4, 2026
4. `≈ 2 blocks/s` / measured 1.83–1.97 per second / Arc mainnet · Nov 19 & Dec 4, 2026

## 五、城里实拍（city）

画面：生产站 https://nightcity.captain-dock.xyz 录屏。先放出块议事厅（议事槌在席位间跳）约 7 秒，再放钟楼（表盘跳格、晴天）约 6 秒。录屏放在白色圆角框里，左上角小标 “LIVE · Night City”。

| # | 英文 | 中文字幕 |
|---|---|---|
| U32 | This is happening right now in Night City. | 这些此刻正在不夜城里发生。 |
| U33 | In the Block Council, the gavel jumps to each block's proposer. | 在出块议事厅，<br>议事槌跳向每个块的提议者。 |
| U34 | At the Clock Tower, every tick is a real block. | 在钟楼，<br>每走一格就是一个真实区块。 |
| U35 | And clear skies mean the road is wide open. | 天是晴的，<br>说明路上很空。 |

## 六、下课 + 小测验（quiz）

画面：三张小卡依次闪过做回顾；下课铃响；测验卡三个选项依次入场。402-E 时小 402 举起 0.006 USDC，U40 时被老师推回去，配“哔哔”。片尾小字 “Unofficial explainer · Not affiliated with Circle · Arc mainnet data, Dec 2026”。

| # | 英文 | 中文字幕 |
|---|---|---|
| U36 | Dollar tolls. Rotating drivers. A quiet road, for now. | 美元过路费，轮流的司机，<br>眼下路很空。 |
| U37 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U38 | How often does Arc make a new block? | Arc 多久出一个块？ |
| U39 | Every twelve seconds, every half second, or every ten minutes? | 每 12 秒、每半秒，<br>还是每 10 分钟？ |
| 402-E | [402] Can I buy the answer for 0.006 USDC? | [402] 0.006 USDC 买个答案行吗？ |
| U40 | Nope. The answer comes next class. | 不行。答案下节课揭晓。 |

测验卡：`A. Every 12 seconds` / `B. About every half second` / `C. Every 10 minutes`。答案 B，放进第 2 集开头 3 秒。

## 配音读法（say 与 text 不同的句子）

| 写法 | 读法 |
|---|---|
| USDC | U S D C |
| EVM-compatible | E V M compatible |
| Layer-1 | layer one |
| ETH | E T H |
| gwei | 先试 “gway”，回听不准再换写法 |
| 0.006、1.9 等数字 | 写成英文读法，如 “one point nine percent” |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| 开放的一层公链，出自 Circle | Circle 博客《Introducing Arc: An Open Layer-1 Blockchain Purpose-built for Stablecoin Finance》 | 2026-12-09 核实 |
| EVM 兼容；USDC 是原生 gas；费用以美元计价、可预期；其他 EVM 链多用 ETH 等波动代币 | Arc 文档 System overview、Stablecoin-native model | 2026-12-09 核实 |
| 正常负载下约 0.1 美分一笔 ERC-20 转账（设计目标） | Arc 文档 Gas and fees | 2026-12-09 核实 |
| 协议最低基础费 20 Gwei（最高 20,000）；0.5 秒出块（吞吐量参数）；gas 单位是 18 位小数的 USDC | Arc 文档 Gas and fees | 2026-12-09 核实 |
| 不到 1 秒最终确认、不可回滚 | Arc 文档 Deterministic finality | 2026-12-09 核实 |
| 许可制 PoA，选定的、身份公开的机构，出块者轮换 | Arc 文档 Consensus layer | 2026-12-09 核实 |
| 30 块 15 个提议者各 2 次（样本，不代表验证者总数） | 设计文档 §4 第 1 集 | 2026-12-09 实测 |
| 平均 1.9%、最高 23%；200 块基础费 20 gwei | 设计文档 §4 第 1 集 | 2026-12-04 实测 |
| 每秒 1.83–1.97 块 | 设计文档 §4 第 1 集 | 2026-11-19、12-04 实测 |
| 0.006 USDC（小 402 的固定梗） | 设计文档 §2.1、第 6 集 x402 中位数 | 2026-11-19 实测 |

## 第 2 版修改对照

| 来源 | 改动 |
|---|---|
| 导演 | 开场去掉寒暄，改成“它就在你手里”；小 402 第 0 帧就在画面里 |
| 导演 | 统一比喻：区块 = 大巴；去掉“车厢”“只有你一辆车” |
| 导演 | 四站改成 First / Next / Then / Last，不再用 “Stop one” |
| 导演 | 删掉和 1.9% 重复的“约 2%”句；合并第一站重复句 |
| 导演 | 新增“转错了能撤销吗”+ 死机冒烟，替换原来多余的 402-C |
| 导演 | U28 补 “percent”，U29 “Over” 改 “Across”，U31 去掉问句 |
| 导演 | 下课加回顾句；402-E 改成“0.006 USDC 买答案”的固定梗 |
| 产品 | U4 不再说“只收美元的高速”（Arc 上也有 EURC），改成“过路费收美元” |
| 产品 | “known institutions” 改成“身份公开的机构”，不再说“知名” |
| 产品 | 402-D 改成“买出块名额”，避免和“付小费加快打包”混淆 |
| 产品 | U23 加 “for now”；U30 改成“协议规定的最低值”；U31 改成“和文档的 0.5 秒相近” |
| 产品 | U2 加 “open”；U16 写明“谁都能用 Arc，但不是谁都能出块”；U7 写明 “like ETH”；U10 加 “under normal load” |
| 产品 | 数据框补 “in this sample” 和 “gwei = billionths of a USDC”；片尾加 “Not affiliated with Circle” |
| 汇总时自查 | 导演给的回顾句里有 “Half-second buses”，会泄露测验答案，改成 “Rotating drivers” |

## 第 3 版修改对照（第二轮复核）

| 来源 | 改动 |
|---|---|
| 产品 | U1 的 “it” 会被听成“那个会涨跌的币”，改成“你手里的 USDC 就能付” |
| 产品 | U28 “一整辆大巴归你”和 23% 自相矛盾，改成“空座多得是” |
| 产品 | U36 “空路”太绝对，改成 “A quiet road, for now” |
| 导演 | U23 不再提“地板”，把包袱留给 U30 |
| 导演 | U12 在第二站就点明“区块 = 大巴”，U21 随之缩短 |
