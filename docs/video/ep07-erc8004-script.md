# 第 7 集 · An ID card for AI agents: ERC-8004 · 口播稿与字幕稿（第 1 版）

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 7 集。本文件由 `video/night-school/ep07-erc8004/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 272 词。

## 说明

- 统一比喻：工牌（身份）、点评（声誉）、质检报告（验证）。
- 开头 3 秒公布第 6 集答案 B（通常由 facilitator 代为上链）。
- 第 4 个要点“登记不代表真实运营”是这集的笑点和落点：办了工牌但从没上过班。
- 不点任何代理或项目名；不评价任何地址；抽样结论只说“抽样”。
- 小测验答案 B（身份是一个 NFT），放进第 8 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 三个注册表：身份、声誉、验证 | U3–U7 |
| 2. 登记身份就是领一个 NFT，资料可以随时更新 | U8–U9 |
| 3. 和 x402 合起来就是 Arc 主推的“代理经济” | U11–U12 |
| 4. 登记不代表真实运营 | U2、U16–U18、U22 |
| （加）所有者不能给自己的代理打分 | U10 |

## 上节课答案

画面：上节课测验卡，B 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. Usually a facilitator. | 上节课答案：B。<br>通常是 facilitator。 |

## 小 402 的傻问题

画面：小 402 举着一张崭新的工牌，得意地转圈；老师举起一张空白点评卡和一张空白质检单。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] I registered an ID on-chain! | [402] 我在链上登记身份了！ |
| 402-B | [402] So now everyone trusts me, right? | [402] 这下大家都信任我了吧？ |
| U2 | Not so fast. An ID says who you are, not how good you are. | 别急。<br>身份只说明你是谁，不说明你干得好不好。 |

## 三个注册表

画面：三张卡依次立起：工牌（Identity · who am I）、点评星星（Reputation · what others say）、质检章（Validation · was the work checked）。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | ERC-8004 is a standard that gives AI agents an on-chain identity. | ERC-8004 是一个标准，<br>给 AI 代理一个链上身份。 |
| U4 | It has three registries. | 它有三个注册表。 |
| U5 | Identity is your work badge. Who are you? | 身份，是你的工牌：<br>你是谁？ |
| U6 | Reputation is like a review site. What do others say about you? | 声誉，像点评网站：<br>别人怎么评价你？ |
| U7 | Validation is an inspection report. Did someone check your work? | 验证，是一份质检报告：<br>有没有人核验过你的活？ |

## 工牌就是一个 NFT

画面：工牌翻过来是一枚 NFT 徽章 #8004；资料卡换了两次内容（update）；一个代理想给自己打五星，被红叉拦下。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U8 | Registering an identity mints you an NFT. | 登记身份，就是给你铸一个 NFT。 |
| U9 | It points to a profile, and the owner can update that profile any time. | 它指向一份资料，<br>所有者随时可以更新。 |
| 402-C | [402] Then I'll give myself five stars! | [402] 那我给自己打五星！ |
| U10 | Nope. The standard says owners can't rate their own agents. | 不行。<br>标准规定，所有者不能给自己的代理打分。 |

## 代理经济

画面：左边工牌（ERC-8004 · who），右边售货机硬币（x402 · pay），中间合成一张“代理经济”卡。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U11 | Now add last class. x402 lets agents pay and get paid. | 再加上上节课的 x402，<br>代理能收钱，也能付钱。 |
| U12 | Put an ID and a wallet together, and Arc calls it the agentic economy. | 有身份，又能收付钱，<br>Arc 管这个叫“代理经济”。 |

## 离谱真数据

画面：数据框依次：累计约 42.7 万个登记；其中 41 万在两周里冒出来（10-28 至 11-11）；抽样拥有者全是空账户；评价约每周 2,800 次，验证 0。一排工牌挂在墙上落灰。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U13 | Now the wild part, from Arc mainnet. | 来看离谱的部分，主网实测。 |
| U14 | About 427,000 agents have registered. | 累计大约 42.7 万个代理登记过。 |
| U15 | About 410,000 of them showed up in just two weeks. | 其中约 41 万个，<br>是在短短两周里冒出来的。 |
| U16 | We sampled their owners. Every one was an empty account. | 我们抽查了它们的所有者，<br>全是空账户。 |
| 402-D | [402] Badges, but nobody ever came to work? | [402] 办了工牌，却从没上过班？ |
| U17 | Pretty much. Reviews run about 2,800 a week. Validations? Zero. | 差不多。<br>评价每周约 2,800 次，验证是零。 |
| U18 | So registering doesn't mean an agent is really running. | 所以，登记了不代表这个代理真在干活。 |

数据框：

1. ≈ 427,000 registered · Arc mainnet · Nov 19, 2026
2. ≈ 410,000 in two weeks · Oct 28 – Nov 11, 2026
3. sampled owners: empty accounts
4. ≈ 2,800 reviews / week · 0 validations · Nov 19, 2026

## 城里实拍

画面：代理人事务所录屏：办事大厅、窗口、档案墙，新的登记和资料变更在流水里出现。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U19 | In Night City, this is the Agent Office. | 在不夜城，这里是代理人事务所。 |
| U20 | Each new badge, profile change, review, or check shows up as someone at a window. | 每一次登记、改资料、评价或验证，<br>都是窗口前的一位访客。 |
| U21 | In one 18-minute stretch, we saw 9 sign-ups and 9 profile updates. | 某一段 18 分钟里，<br>我们看到 9 次登记、9 次资料更新。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 拿工牌当答题卡，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U22 | Badge, reviews, inspection. And an ID isn't trust. | 工牌、点评、质检。<br>有身份不等于被信任。 |
| U23 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U24 | On Arc, what is an ERC-8004 agent identity? | 在 Arc 上，<br>ERC-8004 的代理身份是什么？ |
| U25 | A password, an NFT, or a bank account? | 一个密码、一个 NFT，<br>还是一个银行账户？ |
| 402-E | [402] My badge says I know the answer! | [402] 我的工牌说我知道答案！ |
| U26 | Badges don't prove that. Answer next class. | 工牌可证明不了这个。<br>答案下节课揭晓。 |

## 小测验

On Arc, what is an ERC-8004 agent identity?：A. A password / B. An NFT / C. A bank account。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| ERC-8004 is a standard that gives AI agents an on-chain identity. | E R C eighty oh oh four is a standard that gives A I agents an on-chain identity. |
| Now add last class. x402 lets agents pay and get paid. | Now add last class. X four oh two lets agents pay and get paid. |
| About 427,000 agents have registered. | About four hundred twenty-seven thousand agents have registered. |
| About 410,000 of them showed up in just two weeks. | About four hundred ten thousand of them showed up in just two weeks. |
| Pretty much. Reviews run about 2,800 a week. Validations? Zero. | Pretty much. Reviews run about twenty-eight hundred a week. Validations? Zero. |
| In one 18-minute stretch, we saw 9 sign-ups and 9 profile updates. | In one eighteen minute stretch, we saw nine sign-ups and nine profile updates. |
| On Arc, what is an ERC-8004 agent identity? | On Arc, what is an E R C eighty oh oh four agent identity? |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| 三个注册表 Identity / Reputation / Validation 已部署在 Arc 主网 | docs.arc.io/arc/references/contract-addresses、src/venue/agents/filters.js | 2026-12-10 核实 |
| 身份 = ERC-721 NFT，register 铸造，setAgentURI 可更新 | eips.ethereum.org/EIPS/eip-8004（Draft） | 2026-12-10 核实 |
| 所有者不能给自己的代理打分 | docs.arc.io/arc/tutorials/register-your-first-ai-agent | 2026-12-10 核实 |
| ERC-8004 + x402 = Arc 说的 agentic economy | docs.arc.io/build/agentic-economy | 2026-12-10 核实 |
| 累计约 42.7 万登记；41 万在 10-28 至 11-11；抽样拥有者全是空账户；评价约每周 2,800、验证 0 | 设计文档 §4 第 7 集 | 2026-11-19 实测 |
| 约 18 分钟内登记 9 次、设置资料 17 次、更新资料 9 次 | 设计文档 §4 第 7 集 | 2026-12-09 实测 |
| 登记不代表真实运营 | src/venue/agents/copy.js 场所说明 | — |
