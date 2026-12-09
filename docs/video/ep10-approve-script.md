# 第 10 集 · What does 'approve' really do? · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 10 集。本文件由 `video/night-school/ep10-approve/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 348 词。

## 说明

- 统一比喻：把家门钥匙交给保洁阿姨；无限授权 = 一把永久钥匙；Permit2 的子授权 = 带有效期的临时门禁卡。
- 开头 3 秒公布第 9 集答案 B（交易手续费分成）。
- 402 点完“授权”以后死机冒烟（误解：又没转钱）。
- Permit2 讲清两层：先给 Permit2 本身授权一次，之后各应用用签名拿带过期时间的子授权。
- 不说任何地址危险，不点应用名；不构成安全建议之外的投资建议。
- 小测验答案 B（撤销，即额度设为 0），放进第 11 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 合约不能直接动你的币，要先授权：允许某个合约最多花多少 | U3–U4 |
| 2. 很多应用默认申请无限授权，方便但合约出问题钱就有风险 | U7–U9 |
| 3. Permit2：用签名授权，可以设过期时间 | U10–U15 |
| 4. 用不到的授权要记得撤销 | U16–U18 |

## 上节课答案

画面：上节课测验卡，B 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. A share of the trading fees. | 上节课答案：B。<br>交易手续费的分成。 |

## 小 402 的傻问题

画面：一个弹窗：Approve？402 想都不想就点了“确认”；老师说完“你刚交出一把钥匙”，402 屏幕一黑、头顶冒烟。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] It's just an "Approve" button. No money moved! | [402] 只是个“授权”按钮，<br>又没转钱！ |
| U2 | No money moved yet. But you just handed someone a key. | 钱是还没动。<br>但你刚把一把钥匙交了出去。 |
| 402-B | [402] …bzzt. | [402] ……滋滋。 |

## 授权 = 交钥匙

画面：一扇家门；402 把钥匙交给一位保洁员（合约），钥匙牌上写着额度“最多 50 USDC”。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | A smart contract can't touch your coins on its own. | 智能合约不能自己动你的币。 |
| U4 | First you approve it: this contract may spend up to this much. | 你得先授权：<br>允许这个合约最多花这么多。 |
| U5 | It's like giving a cleaner the key to your home. | 就像把家门钥匙交给保洁阿姨。 |
| U6 | Handy. They can do the job without you standing there. | 很方便，<br>你不在家她也能干活。 |

## 无限授权 = 永久钥匙

画面：钥匙变成发红光的万能钥匙，额度牌变成“∞”；远处合约的房子出现裂缝（出问题），钥匙仍在别人手里。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U7 | Many apps ask for an unlimited approval by default. | 很多应用默认申请无限授权。 |
| U8 | That's a key that works until you take it back, with no spending limit. | 这等于一把一直有效、直到你收回的钥匙，<br>还没有花费上限。 |
| U9 | It saves you clicks. But if that contract goes wrong, all your coins of that kind are at risk. | 省了点击。<br>可一旦那个合约出问题，你钱包里那种币都可能有风险。 |
| 402-C | [402] So I gave out a forever key? | [402] 所以我配出去的是永久钥匙？ |

## Permit2 = 临时门禁卡

画面：前台一张总授权（给 Permit2 的那一次）；之后每个应用拿到一张带沙漏的门禁卡（签名、带额度、到期失效）。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U10 | Permit2 is a shared approval contract on Arc. | Permit2 是 Arc 上通用的授权合约。 |
| U11 | You approve Permit2 once, often with no limit. | 你先给 Permit2 授权一次，<br>常常是不限额的。 |
| U12 | Think of Permit2 as the front desk. It holds the big key. | 把 Permit2 想成前台，<br>大钥匙在它那儿。 |
| U13 | Then each app gets a signed pass, with a limit and an expiry time. | 之后每个应用拿到一张签名的门禁卡，<br>有额度，也有过期时间。 |
| U14 | Like a temporary access card that usually stops working on its own. | 像一张通常会到点失效的临时门禁卡。 |
| U15 | Signing a pass costs no gas, so it's easy to sign without reading. Read it anyway. | 签门禁卡不花 gas，<br>很容易看都不看就签。还是要看。 |

## 用不到就撤销

画面：402 把一把旧钥匙丢进回收桶；额度牌从 ∞ 变成 0。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U16 | And approvals don't expire just because you forgot about them. | 授权不会因为你忘了就自己失效。 |
| U17 | If you don't need one anymore, set it back to zero. That's revoking. | 用不到的授权，<br>把额度改回 0，这就是撤销。 |
| U18 | Some wallets and tools can list your approvals. | 有些钱包和工具，<br>能列出你给过的授权。 |
| 402-D | [402] Keys back, please! | [402] 钥匙还我！ |

## 离谱真数据

画面：两个数据框：Permit2 授权约每分钟 10 次；USDC 直接授权约每分钟 1.6 次。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U19 | Now some real numbers from Arc mainnet. | 来看主网实测数字。 |
| U20 | Inside Permit2, about 10 approvals a minute were set on-chain. | Permit2 里，<br>链上每分钟约设 10 次授权。 |
| U21 | Direct USDC approvals, about 1.6 times a minute. | 直接给 USDC 的授权，<br>大约每分钟 1.6 次。 |
| U22 | That's a lot of keys being cut. | 钥匙一把接一把地配。 |

数据框：

1. Permit2 Approval events ≈ 10 / min · signed permits not counted · Arc mainnet · Dec 6, 2026
2. direct USDC approvals ≈ 1.6 / min · Arc mainnet · Dec 6, 2026

## 城里实拍

画面：钥匙铺录屏：每次授权磨一把钥匙挂上墙；无限额度的发红光；撤销的投进回收桶；Permit2 钥匙带沙漏。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U23 | In Night City, this is the Key Cutter. | 在不夜城，这里是钥匙铺。 |
| U24 | Every USDC, EURC, or Permit2 approval cuts a key and hangs it on the wall. | 每一次 USDC、EURC 或 Permit2 授权，<br>都磨一把钥匙挂上墙。 |
| U25 | Unlimited ones glow red. Revoked ones go in the bin. Permit2 keys carry an hourglass. | 无限额度的发红光，撤销的扔进回收桶，<br>Permit2 的钥匙带一个沙漏。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想把测验也授权给老师代答，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U26 | Approve hands over a key. Unlimited means no limit. Permit2 passes expire, but the key to Permit2 stays. | 授权就是交钥匙，无限授权没有上限。<br>Permit2 的门禁卡会过期，但给 Permit2 的那把钥匙还在。 |
| U27 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U28 | What should you do with an approval you no longer need? | 用不到的授权，<br>应该怎么办？ |
| U29 | Leave it, set it to zero, or make it unlimited? | 放着不管、把额度改成 0，<br>还是改成无限？ |
| 402-E | [402] I approve you to answer for me! | [402] 我授权你替我答！ |
| U30 | Request denied. Answer next class. | 授权驳回。<br>答案下节课揭晓。 |

## 小测验

What should you do with an approval you no longer need?：A. Leave it / B. Set it to zero / C. Make it unlimited。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| First you approve it: this contract may spend up to this much. | First you approve it. This contract may spend up to this much. |
| Permit2 is a shared approval contract on Arc. | Permit two is a shared approval contract on Arc. |
| You approve Permit2 once, often with no limit. | You approve Permit two once, often with no limit. |
| Think of Permit2 as the front desk. It holds the big key. | Think of Permit two as the front desk. It holds the big key. |
| Inside Permit2, about 10 approvals a minute were set on-chain. | Inside Permit two, about ten approvals a minute were set on-chain. |
| Direct USDC approvals, about 1.6 times a minute. | Direct U S D C approvals, about one point six times a minute. |
| Every USDC, EURC, or Permit2 approval cuts a key and hangs it on the wall. | Every U S D C, E U R C, or Permit two approval cuts a key and hangs it on the wall. |
| Unlimited ones glow red. Revoked ones go in the bin. Permit2 keys carry an hourglass. | Unlimited ones glow red. Revoked ones go in the bin. Permit two keys carry an hourglass. |
| Approve hands over a key. Unlimited means no limit. Permit2 passes expire, but the key to Permit2 stays. | Approve hands over a key. Unlimited means no limit. Permit two passes expire, but the key to Permit two stays. |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| ERC-20 approve 设额度；额度为 0 即撤销 | EIP-20；openspec/specs/venue-keys | 2026-12-10 核实 |
| Permit2 是 Arc 上通用的签名授权合约 | docs.arc.io/arc/references/contract-addresses | 2026-12-10 核实 |
| 先给 Permit2 授权（常为无限），各应用再用签名拿带额度和过期时间的子授权 | docs.uniswap.org/contracts/permit2/overview；developers.circle.com/stablefx/howtos/grant-usdc-allowance-permit2 | 2026-12-10 核实 |
| Permit2 授权约每分钟 10 次，USDC 直接授权约 1.6 次 | 设计文档 §4 第 10 集 | 2026-12-06 实测 |
| 钥匙铺：万能钥匙发红光、额度 0 投回收桶、Permit2 沙漏 | openspec/specs/venue-keys | — |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | 402 死机挪到老师说完“交出钥匙”之后；加 Permit2 = 前台的比喻；加签名风险提示；加“钱包和区块浏览器能列出授权”；U9 缩短 |
| 产品 | U17 改为“Permit2 里链上每分钟约设 10 次授权”（签名 permit 不计）；U21 限定 USDC、EURC、Permit2；U8 改“直到你收回”；U9 说具体是那一种币；U13 改“通常会到点失效”；回顾句点明给 Permit2 的那把钥匙不会过期；U19 去掉“一整天” |
| 两方复核 | U12 删掉与 U13 重复的半句；U9 缩短；U18 改“有些钱包和工具” |
