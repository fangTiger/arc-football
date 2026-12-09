# 第 5 集 · One balance, every chain · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 5 集。本文件由 `video/night-school/ep05-gateway/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 304 词。

## 说明

- 统一比喻：一张连锁店通用的储值卡。充一次值，哪家分店都能刷。
- 开头 3 秒公布第 4 集答案 B（原生 USDC）。
- 城里实拍：金库，存入胶囊滑进金库门，转出坐运钞车去跨链桥，批处理从侧门开出。
- 小测验答案 B（转账费为零，gas 照付）；第 6 集公布时要说全：“B. Zero transfer fee. Gas still applies.”

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 先把 USDC 存进 Gateway，就有了一份跨链通用的余额 | U3–U8 |
| 2. 需要在哪条链用，就在哪条链直接取出 | U9–U10 |
| 3. 背后按批次结算（BatchProcessed） | U11、U24 |
| 4. 和第 4 集的区别：CCTP 一笔一笔搬，Gateway 先存好、随取随用 | U12–U14 |
| （加）非托管：没有你的授权，Circle 动不了存款 | U8 |
| （加）经 Gateway 进出 Arc 不收转账费，gas 照付 | U15 |

## 上节课答案

画面：上节课测验卡，B 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. Native USDC lands on the other chain. | 上节课答案：B。<br>到对面那条链的是原生 USDC。 |

## 小 402 的傻问题

画面：小 402 在三座桥之间来回跑，累得冒汗，身后的路线越画越乱。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] Chain A, cross. Chain B, cross again. Chain C... | [402] 去 A 链，过桥。去 B 链，再过桥。去 C 链…… |
| 402-B | [402] Do I cross every single time? | [402] 每次都得过一遍桥？ |
| U2 | Not with Gateway. Deposit once, spend anywhere. | 用 Gateway 就不用。<br>存一次，到处花。 |

## 一句话 + 比喻

画面：一张霓虹储值卡，卡面写 USDC · Gateway；周围三家分店（三条链）都亮起“可刷”。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | Gateway is Circle's tool for one unified USDC balance. | Gateway 是 Circle 的工具，<br>让你有一份统一的 USDC 余额。 |
| U4 | Think of a prepaid card for a chain of stores. | 想象一张连锁店的储值卡。 |
| U5 | Load it once, and every branch will take it. | 充一次值，<br>哪家分店都能刷。 |
| U6 | Your deposits can sit on different chains, but you see one balance. | 你的存款可以分散在不同的链上，<br>但你看到的是一份余额。 |

## 怎么运作

画面：左：存进金库（Gateway Wallet）；签名锁图标；右：在目标链取出（Gateway Minter），秒表显示 < 0.5 s；底部一排小运钞车代表批次结算。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U7 | Step one. Deposit USDC into Gateway on any supported chain. | 第一步：在任一支持的链上，<br>把 USDC 存进 Gateway。 |
| U8 | It goes into a vault contract. Circle can't move it without your authorization. | 钱进了一个金库合约，<br>没有你的授权，Circle 也动不了。 |
| U9 | Step two. When you need it on another chain, just ask for it there. | 第二步：要在别的链上用，<br>直接在那边取。 |
| U10 | Once your deposit is final, Circle says transfers take under half a second. | 存款确认之后，按 Circle 的说法，<br>转账不到半秒。 |
| U11 | Behind the scenes, the first chain settles up later. The vault logs it in batches. | 在后台，原来那条链稍后补账，<br>金库按批次记录。 |

## 和上节课的区别

画面：左：CCTP 一辆辆车单程跑；右：Gateway 一张卡在三家店刷；最后一个小卡：经 Gateway 进出 Arc，转账费 0，gas 照付。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U12 | Here's the difference from last class. | 这就是和上节课的区别。 |
| U13 | CCTP moves your money one trip at a time. | CCTP 一趟一趟地搬钱。 |
| U14 | With Gateway, you load the card first. Then you spend it wherever you are. | 用 Gateway，先由你把卡充好，<br>你在哪儿就在哪儿花。 |
| U15 | And moving to or from Arc through Gateway has no transfer fee. You still pay gas. | 而且经 Gateway 进出 Arc<br>不收转账费，gas 照付。 |
| 402-C | [402] One card. No more bridge marathons! | [402] 一张卡，不用再跑过桥马拉松了！ |

## 离谱真数据

画面：两个数据框：7 天存入 3,987 笔共约 3.55 亿 USDC；转出 16,470 笔共约 3.54 亿；中间一扇旋转门。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U16 | Real numbers from Arc mainnet, over seven days. | 主网实测，7 天的数字。 |
| U17 | About four thousand deposits brought in roughly 355 million USDC. | 约 4,000 笔存入，<br>带进约 3.55 亿 USDC。 |
| U18 | Over sixteen thousand transfers took out about 354 million. | 一万六千多笔转出，<br>带走约 3.54 亿。 |
| 402-D | [402] So the vault is a revolving door? | [402] 所以金库是个旋转门？ |
| U19 | Pretty much. Almost as much went out as came in. | 差不多。<br>进多少，几乎就出多少。 |
| U20 | On average, big chunks in, smaller pieces out. | 平均来看，<br>大块进，小块出。 |

数据框：

1. 3,987 deposits · ≈ 355M USDC in（USDC only）· 7 days · Arc mainnet · to Nov 19, 2026
2. 16,470 transfers out · ≈ 354M USDC out · same 7 days
3. 换算：平均每笔存入约 8.9 万，每笔转出约 2.1 万（由同一组 7 天数据换算）

## 城里实拍

画面：金库录屏：胶囊滑进金库门、气动管、运钞车开出。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U21 | In Night City, this is the Vault. | 在不夜城，这里是金库。 |
| U22 | Deposits slide in through the vault door. | 存入的钱，<br>从金库门滑进去。 |
| U23 | Transfers out ride armored vans to the Bridge. | 转出的钱，<br>坐运钞车去跨链桥。 |
| U24 | And each batch rolls out of the side gate. | 每个批次，<br>从侧门开出去。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想把答案存进金库下节课再取，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U25 | Load the card. One balance. Spend it anywhere. | 充好卡，一份余额，<br>到哪儿都能花。 |
| U26 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U27 | What's the transfer fee for moving USDC to Arc through Gateway? | 经 Gateway 把 USDC 转到 Arc，<br>转账费是多少？ |
| U28 | One percent, zero, or ten dollars? | 百分之一、零，<br>还是十美元？ |
| 402-E | [402] Can I deposit my answer and withdraw it next class? | [402] 我能把答案存进去，下节课再取吗？ |
| U29 | Cute. Answer next class. | 想得挺美。<br>答案下节课揭晓。 |

## 小测验

What's the transfer fee for moving USDC to Arc through Gateway?：A. One percent / B. Zero / C. Ten dollars。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| Answer from last class: B. Native USDC lands on the other chain. | Answer from last class: B. Native U S D C lands on the other chain. |
| Gateway is Circle's tool for one unified USDC balance. | Gateway is Circle's tool for one unified U S D C balance. |
| Step one. Deposit USDC into Gateway on any supported chain. | Step one. Deposit U S D C into Gateway on any supported chain. |
| CCTP moves your money one trip at a time. | C C T P moves your money one trip at a time. |
| About four thousand deposits brought in roughly 355 million USDC. | About four thousand deposits brought in roughly three hundred fifty-five million U S D C. |
| Over sixteen thousand transfers took out about 354 million. | Over sixteen thousand transfers took out about three hundred fifty-four million. |
| What's the transfer fee for moving USDC to Arc through Gateway? | What's the transfer fee for moving U S D C to Arc through Gateway? |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| 统一余额、非托管托管合约、存款确认后不到 500 毫秒在目标链铸造 | developers.circle.com/gateway、gateway/concepts/technical-guide | 2026-12-10 核实 |
| 没有用户授权 Circle 不能转走或销毁存款；7 天免信任取回 | developers.circle.com/gateway/concepts/technical-guide | 2026-12-10 核实 |
| Arc 作为源链或目标链时不收转账费；gas 费另计 | developers.circle.com/gateway/references/fees | 2026-12-10 核实 |
| 7 天存入 3,987 笔约 3.55 亿、转出 16,470 笔约 3.54 亿 | 设计文档 §4 第 5 集 | 截至 2026-11-19 的 7 天实测 |
| 城里：存入胶囊进金库门、转出运钞车去跨链桥、批处理从侧门开出（BatchProcessed） | openspec/specs/venue-vault | — |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | U14 去掉第三个比喻 park，回到储值卡；U9 问句改陈述；U17、U18 旁白取整、数据框留精确数；测验题改成正常问句；数据段加“大块进，小块出” |
| 产品 | U10 改为 Circle 原话“余额就绪后转账不到半秒”，不说铸造到账；U11 改为“源链稍后补账，金库按批次记录”；U8 改为“授权”；第 6 集公布答案时说全“gas 照付” |
| 两方复核 | U10 保留“按 Circle 的说法、转账不到半秒”（不说到账）；U11 拆两句；U14 改为“由你充卡”；“大块进小块出”标明是平均 |
