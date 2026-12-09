# venue-post Specification

## Purpose
TBD - created by archiving change add-venue-post. Update Purpose after archive.
## Requirements
### Requirement: 邮局事件与动作
系统 SHALL 从 FundsManagement 的 OutgoingTransactionProcessed / IncomingTransactionProcessed 和 Accounts 的 UserAccountCreated 日志产出邮局动作：
- 出账为“寄出”：一封信盖上币种邮戳、贴上类型邮票，投进对应币种的邮袋（EUR、USD、GBP、SGD、其他）；
- 入账为“收到”：邮递员把信送回信格墙；
- 开户为“新信箱”：墙上多一个信箱。

金额 SHALL 以事件里的法币金额（18 位小数）和 ISO 币种为准，不换算成 USDC。不认识的交易类型在流水、详情摘要、跑马灯和报告里 SHALL 一律显示“其他”，链上原文只出现在“技术细节”里。reducer MUST 是纯函数，每个动作带 `ref` 和 `reason`，同一 ref 只计一次。

#### Scenario: 一笔刷卡
- **WHEN** 读到一条 OutgoingTransactionProcessed，类型为 `Card-Debit-POS`，币种 `EUR`，金额 `10e18`
- **THEN** 一封盖着 EUR 邮戳、贴着“刷卡”邮票的信投进 EUR 邮袋，记分牌的寄出笔数加 1，EUR 金额加 10.00

#### Scenario: 不认识的币种
- **WHEN** 币种字段不是 3 个大写字母
- **THEN** 信投进“其他”邮袋，邮戳显示“?”

### Requirement: 隐私与品牌
邮局详情卡 SHALL 显示该笔记录的用户钱包地址（出账取 sourceWallet，入账取 targetWallet，开户取账户所有者），并提供“复制”和“查地址”（在邮局内打开查地址面板）。流水、跑马灯和报告 MUST NOT 显示钱包地址。交易哈希 SHALL 显示在详情卡主字段区，可点击跳转到区块浏览器交易页；结算代币和数据来源说明 SHALL 出现在详情卡的“技术细节”折叠里。场景和招牌 MUST NOT 出现发卡机构的名字、logo 或配色；数据来源 SHALL 写明“数据来自 Wirex 公开的合约，本项目与其无关联”。

#### Scenario: 详情卡
- **WHEN** 用户点开一封信
- **THEN** 详情卡显示类型、方向、币种、金额、时间、区块、钱包地址和交易哈希；钱包地址带复制和查地址，交易哈希可点击打开区块浏览器

#### Scenario: 流水不显示地址
- **WHEN** 用户浏览邮局流水和跑马灯
- **THEN** 列表里没有任何 0x 钱包地址

### Requirement: 邮班与邮戳统计
系统 SHALL 以 30 分钟为一个邮班，按整点和半点对齐。换班时生成“邮戳统计”（1200×675）：币种构成、类型构成、按币种分开的寄出和收到金额、最活跃的一分钟、新信箱数，以及网址、网络、区块范围和非官方声明。生成时 MUST NOT 发出网络请求。

#### Scenario: 换班
- **WHEN** 时间走过半点
- **THEN** 记分牌清零，上一个邮班的邮戳统计可以打开，里面没有任何地址

### Requirement: 邮局读取预算
邮局 SHALL 只在前台运行专属查询：每 12 秒 1 个合并过滤条件（FundsManagement 与 Accounts，限定 3 个 topic0），单次响应 MUST NOT 超过 36 KB，超出时按 VenueKit 规则跳块并提示。第一次进入时回填最近 10 分钟，严格 ≤120 KB、≤4 个请求。后台柜台告示板每 120 秒查询 1 次委托单开单事件，按 intentType 过滤掉返现，区块范围 ≤200，单次 ≤36 KB，只计数。地图抽样每 120 秒最多 1 次。

#### Scenario: 专属查询节奏
- **WHEN** 用户在邮局停留 60 秒
- **THEN** 出入账查询不超过 6 次，每次响应 ≤36 KB，告示板查询不超过 1 次

### Requirement: 邮局 HUD
系统 SHALL 显示：
- 记分牌：寄出笔数、收到笔数、最多的币种、最多的类型、新信箱数、时段剩余；
- 流水：时间、方向、类型、币种和金额；
- 跑马灯；
- 深挖：币种构成环图、类型分布；
- 后台柜台告示板：近期各类委托单的抽样笔数，单型按充值、提现、兑换、理财、借款、积分兑换命名。

链上文本 MUST NOT 写入 innerHTML。

#### Scenario: 告示板
- **WHEN** 告示板抽样读到 3 笔充值、1 笔兑换
- **THEN** 告示板显示“充值 3 · 兑换 1（抽样）”，不显示返现

### Requirement: 邮局大厅场景、声音与调试
邮局 SHALL 是夜间邮局大厅，包括分拣台、4 个币种邮袋、信格墙、后台柜台告示板，以及持续忙碌的背景人物（分拣员、排队的人、进出的邮递员）。高档 ≤220 draw call、≤22 万三角面。系统 SHALL 用 WebAudio 合成盖章、信件滑落、邮袋落地的声音，进出时交叉淡化 600 ms。系统 SHALL 提供 `window.__debug.venue('post')`，返回邮班、记分、回填状态和渲染统计。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在邮局默认机位
- **THEN** `__debug.place().render.calls` ≤ 220，`triangles` ≤ 220000

### Requirement: 邮局大厅陈设第二轮
邮局的邮局大厅 SHALL 按本次变更补齐陈设：
- 柜台加邮政秤（寄出时信件放上去称一下）、邮戳台和印泥、一排橡皮章。
- 墙面加“邮资表”公告板（只写类型和图示，不写真实品牌和价格）、一面挂钟已有，再加一张城市地图海报。
- 信格墙下加分拣筐和一辆帆布邮件推车；门口加一个立式邮筒。
- 地面棋盘格保留，柜台前加一块防滑地垫。
陈设 MUST 是程序化几何体，MUST NOT 出现真实品牌。由陈设触发的小动作 MUST 只对应真实链上事件，背景陈设和背景角色 MUST NOT 可点击、MUST NOT 进入流水或统计。

#### Scenario: 默认机位可读
- **WHEN** 桌面 1440×900 高档进入 `?place=post`，面板展开
- **THEN** 新增陈设在默认机位可见，标牌文字完整可读，主体不被右侧面板遮挡

#### Scenario: 背景陈设不可点击
- **WHEN** 用户点击新增的背景陈设或背景角色
- **THEN** 不打开详情卡，流水和记分牌没有变化

