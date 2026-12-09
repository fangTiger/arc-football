# 第 5 集 · One balance, every chain · 口播稿与字幕稿（第 1 版）

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 5 集。本文件由 `video/night-school/ep05-gateway/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 288 词。

## 说明

- 统一比喻：一张连锁店通用的储值卡。充一次值，哪家分店都能刷。
- 开头 3 秒公布第 4 集答案 B（原生 USDC）。
- 城里实拍：金库，存入胶囊滑进金库门，转出坐运钞车去跨链桥，批处理从侧门开出。
- 小测验答案 B（经 Gateway 进出 Arc 不收转账费，gas 照付），放进第 6 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 先把 USDC 存进 Gateway，就有了一份跨链通用的余额 | U3–U8 |
| 2. 需要在哪条链用，就在哪条链直接取出 | U9–U10 |
| 3. 背后按批次结算（BatchProcessed） | U11、U23 |
| 4. 和第 4 集的区别：CCTP 一笔一笔搬，Gateway 先存好、随取随用 | U12–U14 |
| （加）非托管：没有你的签名，Circle 动不了存款 | U8 |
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
| U8 | It goes into a vault contract. Circle can't move it without your signature. | 钱进了一个金库合约，<br>没有你的签名，Circle 也动不了。 |
| U9 | Step two. Need it on another chain? Just ask for it there. | 第二步：要在别的链上用，<br>直接在那边取。 |
| U10 | Once your deposit is final, it's minted there in under half a second. | 存款确认之后，<br>不到半秒就在那边铸造到账。 |
| U11 | Behind the scenes, Gateway settles up in batches. | 在后台，<br>Gateway 按批次结算。 |

## 和上节课的区别

画面：左：CCTP 一辆辆车单程跑；右：Gateway 一张卡在三家店刷；最后一个小卡：经 Gateway 进出 Arc，转账费 0，gas 照付。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U12 | Here's the difference from last class. | 这就是和上节课的区别。 |
| U13 | CCTP moves your money one trip at a time. | CCTP 一趟一趟地搬钱。 |
| U14 | Gateway parks it first, then lets you spend it wherever you are. | Gateway 先把钱存好，<br>你在哪儿就在哪儿花。 |
| U15 | And moving to or from Arc through Gateway has no transfer fee. You still pay gas. | 而且经 Gateway 进出 Arc<br>不收转账费，gas 照付。 |
| 402-C | [402] One card. No more bridge marathons! | [402] 一张卡，不用再跑过桥马拉松了！ |

## 离谱真数据

画面：两个数据框：7 天存入 3,987 笔共约 3.55 亿 USDC；转出 16,470 笔共约 3.54 亿；中间一扇旋转门。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U16 | Real numbers from Arc mainnet, over seven days. | 主网实测，7 天的数字。 |
| U17 | 3,987 deposits brought in about 355 million USDC. | 3,987 笔存入，<br>约 3.55 亿 USDC 进来。 |
| U18 | 16,470 transfers took out about 354 million. | 16,470 笔转出，<br>约 3.54 亿出去。 |
| 402-D | [402] So the vault is a revolving door? | [402] 所以金库是个旋转门？ |
| U19 | Pretty much. Almost as much went out as came in. | 差不多。<br>进多少，几乎就出多少。 |

数据框：

1. 3,987 deposits · ≈ 355M USDC in · 7 days · Arc mainnet · to Nov 19, 2026
2. 16,470 transfers out · ≈ 354M USDC out · same 7 days

## 城里实拍

画面：金库录屏：胶囊滑进金库门、气动管、运钞车开出。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U20 | In Night City, this is the Vault. | 在不夜城，这里是金库。 |
| U21 | Deposits slide in through the vault door. | 存入的钱，<br>从金库门滑进去。 |
| U22 | Transfers out ride armored vans to the Bridge. | 转出的钱，<br>坐运钞车去跨链桥。 |
| U23 | And each batch rolls out of the side gate. | 每个批次，<br>从侧门开出去。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想把答案存进金库下节课再取，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U24 | Load the card. One balance. Spend it anywhere. | 充好卡，一份余额，<br>到哪儿都能花。 |
| U25 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U26 | Moving USDC to Arc through Gateway: what's the transfer fee? | 经 Gateway 把 USDC 转到 Arc，<br>转账费是多少？ |
| U27 | One percent, zero, or ten dollars? | 百分之一、零，<br>还是十美元？ |
| 402-E | [402] Can I deposit my answer and withdraw it next class? | [402] 我能把答案存进去，下节课再取吗？ |
| U28 | Cute. Answer next class. | 想得挺美。<br>答案下节课揭晓。 |

## 小测验

Moving USDC to Arc through Gateway: what's the transfer fee?：A. One percent / B. Zero / C. Ten dollars。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| Answer from last class: B. Native USDC lands on the other chain. | Answer from last class: B. Native U S D C lands on the other chain. |
| Gateway is Circle's tool for one unified USDC balance. | Gateway is Circle's tool for one unified U S D C balance. |
| Step one. Deposit USDC into Gateway on any supported chain. | Step one. Deposit U S D C into Gateway on any supported chain. |
| CCTP moves your money one trip at a time. | C C T P moves your money one trip at a time. |
| 3,987 deposits brought in about 355 million USDC. | Three thousand nine hundred eighty-seven deposits brought in about three hundred fifty-five million U S D C. |
| 16,470 transfers took out about 354 million. | Sixteen thousand four hundred seventy transfers took out about three hundred fifty-four million. |
| Moving USDC to Arc through Gateway: what's the transfer fee? | Moving U S D C to Arc through Gateway: what's the transfer fee? |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| 统一余额、非托管托管合约、存款确认后不到 500 毫秒在目标链铸造 | developers.circle.com/gateway、gateway/concepts/technical-guide | 2026-12-10 核实 |
| 没有用户授权 Circle 不能转走或销毁存款；7 天免信任取回 | developers.circle.com/gateway/concepts/technical-guide | 2026-12-10 核实 |
| Arc 作为源链或目标链时不收转账费；gas 费另计 | developers.circle.com/gateway/references/fees | 2026-12-10 核实 |
| 7 天存入 3,987 笔约 3.55 亿、转出 16,470 笔约 3.54 亿 | 设计文档 §4 第 5 集 | 截至 2026-11-19 的 7 天实测 |
| 城里：存入胶囊进金库门、转出运钞车去跨链桥、批处理从侧门开出（BatchProcessed） | openspec/specs/venue-vault | — |
