# 第 13 集 · Anyone can launch a coin, with any name · 口播稿与字幕稿（第 3 版 · 导演、产品两方评审通过（2026-12-10））

> 依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md` §4 第 13 集。本文件由 `video/night-school/ep13-launch/script.json` 生成，改稿请改 script.json。
> 旁白：U 老师（晓辰音色，英文）。小 402 不配音，只出气泡字和“哔哔”音效。字幕：画面烧英文；另出 `.en.vtt`、`.zh.vtt`。
> 篇幅：旁白约 354 词。

## 说明

- 统一比喻：街边印传单，谁都能印，标题随便写。
- 开头 3 秒公布第 12 集答案 B（利用率上升，借款利率上升）。
- 不点发射平台名；只说“这个发射合约”。
- 风险提示：谁都能发，名字什么也证明不了，认地址不认名字，可能亏光；只展示链上数据，不构成投资建议。
- 小测验答案 C（名字什么也证明不了），放进第 14 集开头。

## 必讲要点对照

| 要点 | 出现在 |
|---|---|
| 1. 通过发射合约发币：代币从零地址铸造，再分给发币人 | U6–U8 |
| 2. 地址大多以 7777 结尾，像统一号段的车牌（并说明尾号也证明不了什么） | U10–U11 |
| 3. 发出来马上进池子交易 | U9 |
| 4. 风险提示：谁都能发，名字可以随便起 | U3–U5、U11、U15–U21、U24 |

## 上节课答案

画面：上节课测验卡，B 选项亮起打勾。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U1 | Answer from last class: B. When utilization goes up, the borrowing rate goes up. | 上节课答案：B。<br>利用率上升，借款利率也上升。 |

## 小 402 的傻问题

画面：402 举着一枚闪亮的新币，上面写着 OFFICIAL。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| 402-A | [402] Launching a coin must be hard. So any coin out there is legit, right? | [402] 发币一定很难吧？<br>所以能发出来的币都靠谱，对吧？ |
| U2 | Afraid not. On Arc, launching one takes a single transaction, and anyone can send it. | 恐怕不是。在 Arc 上，发一个币只要一笔交易，<br>谁都能发。 |

## 街边传单

画面：街角一面墙，贴满传单，标题五花八门；一台复印机不停吐纸。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U3 | Think of flyers on a street corner. Anyone can print one, with any headline. | 想想街角的传单：<br>谁都能印，标题随便写。 |
| U4 | A new coin is the same. Its name is just text the creator types in. | 新币也一样：<br>名字只是发币人自己打的一行字。 |
| 402-B | [402] So I could call mine Official Bank Coin? | [402] 那我可以叫它“官方银行币”？ |
| U5 | You could. And that's exactly the problem. | 可以。<br>问题就出在这儿。 |

## 一次发射

画面：复印机（不用印钞机，和传单比喻统一）：吐出一叠传单 → 一小撮进碎纸机（没人能动的地址）→ 其余交给发币人 → 贴上夜市摊位（进池子）。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U6 | Here's one launch on Arc, step by step. | 来看 Arc 上的一次发射。 |
| U7 | The creator calls a launch contract. New tokens appear out of the zero address, meaning out of nowhere. | 发币人调用发射合约，<br>新代币从零地址冒出来，也就是凭空出现。 |
| U8 | In the one we traced, that was a billion tokens. A sliver went to a dead address. The rest went to the creator. | 我们追踪的那一枚铸了 10 亿个，<br>一小撮转进了没人能动的地址，其余都给了发币人。 |
| U9 | About five seconds later, the creator put them into a pool. Buying began seconds after that. | 大约 5 秒后，发币人把币放进池子，<br>又过几秒，就有人开始买。 |
| U10 | Most coins from this contract have addresses ending in 7777, like plates from one series. | 这个发射合约发出来的币，地址大多以 7777 结尾，<br>像同一个号段的车牌。 |
| U11 | But anyone can make an address end in 7777. A pretty suffix proves nothing either. | 但谁都能把地址磨成 7777 结尾，<br>好看的尾号也证明不了什么。 |

## 离谱真数据

画面：数据框依次出现：48 小时约 770 枚；约每小时 16 枚；最近 24 小时全部以 7777 结尾；一张写着 “United States Dollar Coin 2” 的传单盖上“不是 USDC”的章。 画面不出现该币的地址、代号、价格或交易入口。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U12 | Now some real numbers from Arc mainnet. | 来看主网实测。 |
| U13 | Over two days, about 770 new coins came out of this one contract. | 两天里，这一个发射合约<br>发出了约 770 枚新币。 |
| U14 | That's about 16 an hour, and every four-hour stretch we checked had new ones. | 约每小时 16 枚，<br>我们查的每个 4 小时段都有新币。 |
| U15 | And one was named United States Dollar Coin 2. | 其中一枚，名字叫<br>United States Dollar Coin 2。 |
| U16 | It has nothing to do with real USDC. | 它和真正的 USDC 毫无关系。 |

数据框：

1. ≈ 770 new coins in 48 hours · ≈ 16 / hour · one launch contract · Arc mainnet · Dec 8–10, 2026
2. last 24 hours: 308 coins, every address ends in 7777 · Arc mainnet · Dec 10, 2026
3. name seen: “United States Dollar Coin 2” · not USDC · Arc mainnet · Dec 10, 2026

## 风险提示

画面：警示卡按实际条数依次出现：谁都能发 / 名字证明不了 / 认地址不认名字 / 筹码集中在发币人 / 可能亏光。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U17 | So before you touch a new coin, remember this. | 所以碰新币之前，<br>记住这些。 |
| U18 | Anyone can launch it. The name proves nothing. | 谁都能发。<br>名字什么也证明不了。 |
| U19 | Check the contract address, not the name. | 认合约地址，<br>别认名字。 |
| U20 | In the one we traced, the creator held almost the whole supply. | 我们追踪的那一枚，<br>几乎全部筹码都在发币人手里。 |
| U21 | And prices can swing wildly. You could lose everything you put in. | 价格可能大起大落，<br>投进去的钱可能全部亏光。 |

## 城里实拍

画面：发射台录屏：新币是带名牌的小火箭，上线时点火升空；还在交易的发光悬停，没人交易的熄灭落回架上。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U22 | In Night City, this is the Meme Launchpad. | 在不夜城，这里是 meme 发射台。 |
| U23 | Each new coin is a rocket with a name tag. Coins still trading glow. Quiet ones drop back to the rack. | 每枚新币是一枚带名牌的火箭。<br>还在交易的发光悬停，没人交易的落回架上。 |
| U24 | Names are set by the creators, not by any real company. None of this is investment advice. | 名称由发币人自己设置，与任何真实公司无关。<br>这里不构成任何投资建议。 |

## 下课 + 小测验

画面：三张回顾卡；下课铃；测验卡；402 想把自己的币命名为“正确答案”，被拒。

| # | 英文（画面字幕） | 中文字幕 |
|---|---|---|
| U25 | Anyone can launch. Flyers everywhere. Check the address. | 谁都能发，传单满天飞，<br>认地址。 |
| U26 | That's the bell. Quick quiz before you go. | 下课铃响了。<br>走之前来道小测验。 |
| U27 | On Arc, what does a new coin's name prove? | 在 Arc 上，一枚新币的名字<br>能证明什么？ |
| U28 | That a company made it, that it's safe, or nothing at all? | 是某家公司发的、它很安全，<br>还是什么也证明不了？ |
| 402-C | [402] I'll launch a coin called Correct Answer! | [402] 我要发一枚币，就叫“正确答案”！ |
| U29 | Nice try. Answer next class. | 想得美。<br>答案下节课揭晓。 |

## 小测验

On Arc, what does a new coin's name prove?：A. That a company made it / B. That it's safe / C. Nothing at all。答案 C，放进下一集开头 3 秒。

## 配音读法（say 与字幕不同的句子）

| 字幕 | 读法 |
|---|---|
| Most coins from this contract have addresses ending in 7777, like plates from one series. | Most coins from this contract have addresses ending in four sevens, like plates from one series. |
| But anyone can make an address end in 7777. A pretty suffix proves nothing either. | But anyone can make an address end in four sevens. A pretty suffix proves nothing either. |
| Over two days, about 770 new coins came out of this one contract. | Over two days, about seven hundred seventy new coins came out of this one contract. |
| That's about 16 an hour, and every four-hour stretch we checked had new ones. | That's about sixteen an hour, and every four-hour stretch we checked had new ones. |
| And one was named United States Dollar Coin 2. | And one was named United States Dollar Coin two. |
| It has nothing to do with real USDC. | It has nothing to do with real U S D C. |

## 出处与日期

| 数字 / 说法 | 出处 | 日期 |
|---|---|---|
| 发射合约 0x9344…e51f；代币从零地址铸出给发射合约，再分给发币人 | openspec/specs/venue-launchpad；主网 RPC 抽查 | 2026-12-10 核实 |
| 抽查 1 枚：铸 10 亿；约 0.49% 进 0x…dead；其余给发币人；约 9 个区块后经 v4 头寸管理器放进池子，几秒后开始有买入 | 主网 RPC 抽查（交易回执与 Transfer 日志） | 2026-12-10 |
| 48 小时约 769 枚（约每小时 16 枚，每 4 小时 49–83 枚）；最近 24 小时 308 枚全部以 7777 结尾；48 小时内 626 枚以 7777 结尾、其余以 777 结尾 | 主网 RPC 探测 | 2026-12-08 至 12-10 |
| 名称 “United States Dollar Coin 2” 的新币，与真 USDC 无关 | 主网 RPC 读取 name() | 2026-12-10 |
| 发射台固定说明：名称由发币人设置、与真实公司无关；不构成投资建议 | openspec/specs/venue-launchpad | — |

## 修改记录

| 来源 | 改动 |
|---|---|
| 导演 | 回顾句不再泄露答案；发射画面改复印机；U7 解释零地址；U8、U21 拆句；数据框 3 补出处日期；7777 读 four sevens |
| 产品 | 加“谁都能磨出 7777 尾号”；U13 改“每个 4 小时段都有新币”；风险加“发币人几乎握有全部筹码”；burned 改 dead address；U9 分开加池和首笔买入；画面不出现示例币地址与价格 |
| 两方复核 | U17 “三件事”改“记住这些”，警示卡按实际条数出 |
