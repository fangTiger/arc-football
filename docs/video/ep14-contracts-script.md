# 第 14 集 · Can a contract change? Initialize, upgrade, own · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 14 集。本文件由 `video/night-school/ep14-contracts/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 321 词。

## 说明

- 统一比喻：盖房装修。初始化是交房验收；代理合约是门面不变、里面重新装修；所有权是谁拿着房产证。
- 开头 3 秒公布第 13 集答案 C（名字什么也证明不了）。
- 工坊固定说明：只展示链上事件，不代表合约安全或可信。
- 小测验答案 A（代理合约升级后地址不变），放进第 15 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 新合约上线会“初始化”，是有人在建东西的信号 | U4–U6 |
| 2. 代理合约：地址不变，逻辑可升级 | U7–U11 |
| 3. 所有权：谁能管这个合约 | U12–U14 |
| 4. “改不了”不一定对：看是不是代理、谁有升级权 | U15–U16 |

## 上节课答案

画面：上节课测验卡，C 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: C. A coin's name proves nothing at all. | 上节课答案：C。<br>新币的名字什么也证明不了。 |

## 小 402 的傻问题

画面：402 指着一块刻着 CONTRACT 的石碑。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] Once a contract is on-chain, it can never change. Right? | [402] 合约一旦上链，<br>就永远改不了，对吧？ |
| U2 | Sometimes. It depends on how it was built, and who holds the deed. | 有时候是。<br>要看它怎么造的，房产证在谁手里。 |

## 盖房与交房

画面：一栋小楼从地基长起来（部署）；交房时门口挂上“已验收”牌（初始化），牌子只能挂一次。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | Think of a building. | 把合约想成一栋楼。 |
| U4 | Deploying puts the building up. Initializing is the handover. The first settings go in, usually just once. | 部署是把楼盖起来，初始化是交房验收：<br>第一批设置写进去，通常只做一次。 |
| U5 | Many contracts announce it with an event called Initialized. It's a sign someone's building. | 很多合约会发一条叫 Initialized 的事件，<br>这是有人在盖楼的信号。 |
| U6 | Not every contract sends this event, though. | 不过，<br>不是每个合约都会发这条事件。 |

## 门面不变，里面装修

画面：楼的门牌号（地址）不动，墙后面的房间整体换成新的；门牌下贴着“PROXY”。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U7 | Some buildings keep the same front door but renovate inside. | 有些楼门面不变，<br>里面重新装修。 |
| U8 | That's an upgradeable proxy. Its address stays the same, but the logic behind it can be swapped. | 这就是可升级的代理合约：<br>地址不变，背后的逻辑可以换掉。 |
| U9 | Swapping the logic is called an upgrade. | 换逻辑，<br>就叫升级。 |
| 402-B | [402] Same front door, different rooms? | [402] 门面没变，屋里全换了？ |
| U10 | Exactly. From outside, you might not notice, unless you check its upgrade events. | 没错。从外面看你可能发现不了，<br>除非去查它的升级事件。 |
| U11 | So a contract you checked last month might run different code today. | 你上个月查过的合约，<br>今天跑的可能已经是另一套代码。 |

## 房产证在谁手里

画面：一本房产证在两个人之间递交；另一个场景里房产证被扔进碎纸机（放弃所有权）。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U12 | Only whoever holds the deed can renovate. | 只有拿着房产证的人，<br>才能装修。 |
| U13 | Upgrade rights usually sit with an owner or admin, sometimes a multisig or timelock. | 升级权通常在所有者或管理员手里，<br>有时是多签或时间锁。 |
| U14 | The deed can be handed over, or given up for good. That's called renouncing. | 房产证可以转给别人，<br>也可以彻底放弃，这叫 renounce。 |
| U15 | So 'it can never change' isn't always true. Check two things. | 所以“永远改不了”不一定对。<br>要看两件事： |
| U16 | Whether it's a proxy, and who holds the upgrade rights. | 是不是代理合约，<br>升级权在谁手里。 |

## 离谱真数据

画面：数据框依次出现：24 小时约 300 笔初始化交易、约 490 个合约；新代理 68 个、真升级 28 次；所有权设立 25 次、移交 4 次。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U17 | Now some real numbers from Arc mainnet, over 24 hours. | 来看主网实测，<br>24 小时的数据。 |
| U18 | About 290 transactions set up roughly 480 new contracts for the first time. | 约 290 笔交易，<br>首次初始化了约 480 个新合约。 |
| U19 | 68 new proxies were born, and 28 existing ones were upgraded. | 新诞生的代理合约 68 个，<br>已有的代理升级了 28 次。 |
| U20 | That's 28 renovations in one day, and not one front door changed. | 一天装修 28 次，<br>门面一个没变。 |
| U21 | Ownership was set up 25 times, and handed over 4 times. | 所有权设立 25 次，<br>移交 4 次。 |

数据框：

1. ≈ 293 transactions · ≈ 480 contracts initialized for the first time (version 1) · ≈ 13 tx / hour · Arc mainnet · 24 h to Dec 10, 2026
2. 68 new proxies (no code before) · 28 upgrades of existing proxies · Arc mainnet · 24 h to Dec 10, 2026
3. ownership set up 25× · handed over 4× (none to zero) · Arc mainnet · 24 h to Dec 10, 2026

## 城里实拍

画面：工坊录屏：装配台组装机器推上上线架；技师给已有机器换零件；递交钥匙。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U22 | In Night City, this is the Dev Workshop. | 在不夜城，这里是开发者工坊。 |
| U23 | Each launch builds a machine. An upgrade swaps a part. Ownership is a key changing hands. | 每次上线组装一台机器；<br>升级是换零件；所有权是递交钥匙。 |
| U24 | It only shows on-chain events. It doesn't mean a contract is safe. | 这里只展示链上事件，<br>不代表合约安全或可信。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 问能不能以后再升级答案，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U25 | Initialize, hand over. Proxy, renovate. Owner, holds the deed. | 初始化，交房；代理，装修；<br>所有者，拿房产证。 |
| U26 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U27 | When an upgradeable proxy is upgraded, what stays the same? | 可升级的代理合约升级之后，<br>什么保持不变？ |
| U28 | Its address, its logic, or nothing at all? | 它的地址、它的逻辑，<br>还是什么都变了？ |
| 402-C | [402] Can I upgrade my answer later? | [402] 我的答案能以后再升级吗？ |
| U29 | Not without the deed. Answer next class. | 没有房产证可不行。<br>答案下节课揭晓。 |

## 小测验

When an upgradeable proxy is upgraded, what stays the same?：A. Its address / B. Its logic / C. Nothing at all。答案 A，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| Now some real numbers from Arc mainnet, over 24 hours. | Now some real numbers from Arc mainnet, over twenty-four hours. |
| About 290 transactions set up roughly 480 new contracts for the first time. | About two hundred ninety transactions set up roughly four hundred eighty new contracts for the first time. |
| 68 new proxies were born, and 28 existing ones were upgraded. | Sixty-eight new proxies were born, and twenty-eight existing ones were upgraded. |
| That's 28 renovations in one day, and not one front door changed. | That's twenty-eight renovations in one day, and not one front door changed. |
| Ownership was set up 25 times, and handed over 4 times. | Ownership was set up twenty-five times, and handed over four times. |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| 工坊口径：Initialized(uint8/uint64)、Upgraded(address)、OwnershipTransferred；同一笔交易多合约初始化合并为一次 | openspec/specs/venue-workshop | — |
| 24 小时：Initialized version 1 共 480 个合约、293 笔交易（另有 11 个 version=max，为锁定的实现合约，不计）；与初始化同交易的 Upgraded 68 条，所在地址交易前均无代码（新代理）；其余 28 条为已有代理升级；所有权设立 25、移交 4（均转给非零地址） | 主网 RPC 只读探测（含 eth_getCode 回查） | 截至 2026-12-10 的 24 小时 |
| 只有使用初始化器的合约才发 Initialized；代理合约地址不变、实现可换；所有权可转移或放弃 | OpenZeppelin Initializable / ERC-1967 / Ownable 通用机制 | — |
| 工坊固定说明：只展示链上事件，不代表合约安全或可信 | openspec/specs/venue-workshop | — |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | U2 钥匙改房产证；U10、U14 改陈述句；U4 拆句；数据段合并、删每小时；加“不是每个合约都发”“上个月查过的合约”“一天装修 28 次门面没变”、renounce；402 台词统一成门面和屋子 |
| 产品 | “通常只做一次”；按 version=1 统计新合约（480 个/293 笔），排除 11 个锁定的实现合约；改“可升级的代理”，测验同步；68 个新代理经 eth_getCode 回查确认部署前无代码；升级权在所有者、管理员、多签或时间锁；U9 补“除非查升级事件”；4 次移交均非零地址 |
| 两方复核 | 均通过，无须再改 |
