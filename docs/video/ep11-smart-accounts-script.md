# 第 11 集 · Smart accounts: ERC-4337 · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 11 集。本文件由 `video/night-school/ep11-smart-accounts/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 340 词。

## 说明

- 统一比喻：普通钱包是一把实体钥匙，丢了就没了；智能账户是一把带人脸识别和紧急联系人的智能门锁。
- 开头 3 秒公布第 10 集答案 B（把额度改成 0）。
- 找回、代付等能力取决于账户合约怎么写，片中说 can，不说 always。
- Arc 的 gas 是 USDC，paymaster 也用 USDC 付。
- 小测验答案 B（paymaster 替你付手续费），放进第 12 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 普通钱包是一把私钥；智能账户是一个合约，规则可以自己定 | U3–U6 |
| 2. 别人替你付手续费、一次打包多笔操作、换钥匙找回账户 | U7–U11 |
| 3. 流程：UserOperation → 打包者提交 → EntryPoint 执行 | U12–U16 |
| 4. Paymaster：替用户付手续费的“请客的人” | U17–U19 |

## 上节课答案

画面：上节课测验卡，B 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. Set it back to zero. | 上节课答案：B。<br>把额度改回 0。 |

## 小 402 的傻问题

画面：402 翻遍口袋找不到钥匙，抱头：一把钥匙掉进下水道。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] I lost my private key. Is my money gone forever? | [402] 我把私钥弄丢了，<br>钱是不是永远找不回来了？ |
| U2 | With a plain wallet and no backup, sadly, yes. But there's another kind of account. | 如果是普通钱包又没有备份，很遗憾，是的。<br>不过还有另一种账户。 |

## 实体钥匙 vs 智能门锁

画面：左边一把老式铜钥匙（plain wallet = one private key）；右边一把智能门锁，带人脸识别、紧急联系人、规则面板（smart account = a contract）。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | A plain wallet is one private key. Like a metal key: lose it with no spare, and it's gone. | 普通钱包就是一把私钥，<br>像一把铜钥匙，丢了又没备用的，就没了。 |
| U4 | A smart account is a contract. You can set its rules. | 智能账户是一个合约，<br>规则可以自己定。 |
| U5 | Think of a smart lock, with face ID and emergency contacts. | 像一把智能门锁，<br>带人脸识别和紧急联系人。 |
| U6 | On Arc, the main standard for this is ERC-4337. | 在 Arc 上，<br>这件事主要靠 ERC-4337 这个标准。 |

## 智能账户能做什么

画面：三张卡依次：别人替你付手续费（一位请客的人）、一次打包多笔操作（一张购物清单一次结账）、换钥匙找回账户（换锁芯）。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U7 | Here's what a smart account can do. | 智能账户能做这些事。 |
| U8 | Someone else can pay your fees. | 别人可以替你付手续费。 |
| U9 | You can bundle several actions into one go, like approve and swap together. | 可以把几步操作一次办完，<br>比如授权和兑换一起做。 |
| U10 | And if your account is set up for it, you can swap in a new key and recover it. | 如果账户事先设好了规则，<br>还能换一把新钥匙，把账户找回来。 |
| U11 | Set that up before you lose the key. Afterward is too late. | 要在丢钥匙之前设好，<br>丢了再设就晚了。 |
| 402-B | [402] A lock that forgives me! | [402] 一把会原谅我的锁！ |

## 流程

画面：三格流程：402 写一张“操作请求”纸条（UserOperation）→ 打包者（bundler）把一叠纸条送上大巴（呼应第 1、2 集的区块大巴）→ 统一入口合约（EntryPoint）先问过智能门锁，再逐张执行。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U12 | Here's the route. | 路线是这样的。 |
| U13 | You don't send a normal transaction. You send a request, called a UserOperation. | 你发的不是普通交易，<br>而是一张“操作请求”，叫 UserOperation。 |
| U14 | It's a note saying what you want done. | 就是一张写着“我要做什么”的纸条。 |
| U15 | A bundler collects these and submits them on-chain. | 打包者（bundler）把它们收齐，<br>提交上链。 |
| U16 | The EntryPoint, one shared contract, checks with your smart lock before running it. | 然后统一入口合约 EntryPoint，<br>先问过你的智能门锁，再执行。 |

## Paymaster：请客的人

画面：餐厅结账：402 摸口袋，一位叫 Paymaster 的人举手“我来”，付的是 USDC。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U17 | The one who pays your fees is called a paymaster. | 替你付手续费的，<br>叫 paymaster。 |
| U18 | Often, it's like a friend who picks up the bill. | 很多时候，<br>就像饭桌上抢着买单的朋友。 |
| U19 | On Arc, gas is paid in USDC, so the paymaster pays in USDC too. | Arc 的 gas 用 USDC 付，<br>paymaster 付的也是 USDC。 |
| 402-C | [402] Dinner's on you! | [402] 这顿你请！ |

## 离谱真数据

画面：两个数据框：操作约每分钟 7 次；新开智能账户约每 2.5 分钟一个。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U20 | Now some real numbers from Arc mainnet. | 来看主网实测数字。 |
| U21 | About 7 UserOperations a minute. | 每分钟约 7 次 UserOperation。 |
| U22 | And a new smart account about every two and a half minutes. | 大约每两分半钟，<br>就有一个新的智能账户开出来。 |

数据框：

1. ≈ 7 UserOperations / min · via the ERC-4337 EntryPoint · Arc mainnet · Dec 6, 2026
2. ≈ 1 new smart account every 2.5 min · via the ERC-4337 EntryPoint · Arc mainnet · Dec 6, 2026

## 城里实拍

画面：公寓楼录屏：窗户一盏盏亮起；飘出“物业代缴”纸条；搬家车开来，点亮一扇新窗。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U23 | In Night City, this is the Apartments. | 在不夜城，这里是公寓楼。 |
| U24 | Each active smart account is a window. Each operation lights it up, or flashes red if it fails. | 每个活跃的智能账户是一扇窗，<br>每次操作亮一下，失败了就闪红。 |
| U25 | When a paymaster pays, a note floats out: fees covered. | paymaster 代付时，<br>会飘出一张“有人请客”的纸条。 |
| U26 | And every new account arrives in a moving van. | 每开一个新账户，<br>就开来一辆搬家车。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想让 paymaster 替它答题，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U27 | A smart lock, not a metal key. A request, a bundler, an EntryPoint. | 智能门锁，不是铜钥匙。<br>操作请求、打包者、统一入口。 |
| U28 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U29 | In ERC-4337, what does a paymaster do? | 在 ERC-4337 里，<br>paymaster 是干什么的？ |
| U30 | Stores your key, pays your fees, or bundles operations? | 保管你的钥匙、替你付手续费，<br>还是打包操作？ |
| 402-D | [402] Can I bundle my answer with yours? | [402] 我的答案能跟你的打包一起交吗？ |
| U31 | Not this one. Answer next class. | 这道不行。<br>答案下节课揭晓。 |

## 小测验

In ERC-4337, what does a paymaster do?：A. Stores your key / B. Pays your fees / C. Bundles operations。答案 B，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| On Arc, the main standard for this is ERC-4337. | On Arc, the main standard for this is E R C forty-three thirty-seven. |
| You don't send a normal transaction. You send a request, called a UserOperation. | You don't send a normal transaction. You send a request, called a User Operation. |
| The EntryPoint, one shared contract, checks with your smart lock before running it. | The Entry Point, one shared contract, checks with your smart lock before running it. |
| On Arc, gas is paid in USDC, so the paymaster pays in USDC too. | On Arc, gas is paid in U S D C, so the paymaster pays in U S D C too. |
| About 7 UserOperations a minute. | About seven User Operations a minute. |
| A smart lock, not a metal key. A request, a bundler, an EntryPoint. | A smart lock, not a metal key. A request, a bundler, an Entry Point. |
| In ERC-4337, what does a paymaster do? | In E R C forty-three thirty-seven, what does a paymaster do? |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| ERC-4337：不改共识层的账户抽象；智能账户可自定义验证、找回；可由他人代付手续费 | eips.ethereum.org/EIPS/eip-4337（Final） | 2026-12-10 核实 |
| Arc 上 EntryPoint v0.7；paymaster 用存在 EntryPoint 的 USDC 付 gas | docs.arc.io/integrate/relayers-and-paymasters | 2026-12-10 核实 |
| UserOperation → bundler → EntryPoint 的流程 | EIP-4337 | 2026-12-10 核实 |
| 操作约每分钟 7 次，新开智能账户约每 2.5 分钟 1 个 | 设计文档 §4 第 11 集 | 2026-12-06 实测 |
| 公寓楼：每个智能账户一扇窗、操作亮灯、物业代缴纸条、搬家车 | openspec/specs/venue-apartments | — |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | 402 测验气泡改为“打包一起交”免泄露；U7、U15 改陈述；bundler 画面改为大巴（与城里搬家车区分）；加“纸条”“先问过智能门锁”“丢钥匙之前设好”；城里纸条中文改“有人请客” |
| 产品 | U2、U3 加“没有备份”；U6 改“主要靠 ERC-4337”（Arc 也支持 EIP-7702）；intent 改 request；U16 加 Often；数据框注明经 EntryPoint；U22 改“活跃的智能账户”，失败闪红 |
| 两方复核 | 回顾句 intent 改 request；U16 改短 |
