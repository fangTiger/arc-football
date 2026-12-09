# venue-bazaar Specification

## Purpose
TBD - created by archiving change add-venue-bazaar-keys. Update Purpose after archive.
## Requirements
### Requirement: 摊位与成交
夜市 SHALL 把每个池子映射为一个摊位：v3 式按池地址，v4 式按 poolId。夜市 SHALL 每 12 秒使用 1 个合并过滤条件查询两种 Swap 签名，降级时间隔为 24 秒，地图抽样复用该过滤条件。v4 式签名只接受池管理器地址，v3 式不限地址。每笔 Swap SHALL 在对应摊位产生一颗火花，买入基础资产为暖色，卖出为冷色；灯笼亮度 = 该摊最近 1 分钟成交笔数；摊前人潮 = 独立地址数（总量 ≤40 个小人）。新出现的池子搭临时摊位，10 分钟无成交则收摊；摊位每 5 分钟按热度重排，最多 16 个，其余合并为“小摊群”。reducer MUST 是纯函数，每个动作带 `ref` 和 `reason`。

#### Scenario: v4 成交
- **WHEN** 专属查询读到一笔 poolId 为 P 的 v4 式 Swap
- **THEN** P 的摊位冒出一颗火花，颜色由 amount 的正负号决定，`reason` 写明方向判定

#### Scenario: 收摊
- **WHEN** 一个临时摊位 10 分钟内没有成交
- **THEN** 该摊位收摊，并从街上移除

### Requirement: 币对与价格
系统 SHALL 按需识别池子的币对：v3 式读 `token0()`、`token1()`；v4 式先向头寸管理合约读 `poolKeys`，查不到时再读 1 次成交收据，从转入和转出池管理器的 Transfer 日志识别两种代币（`0xffff…fffe` 视为原生 USDC）。`token0()`、`token1()`、`poolKeys`、`decimals()` 这类只读调用 SHALL 经 Multicall3（`0xcA11bde05977b3631167028862bE2a173976CA11`）的 `aggregate3` 批量发出：30ms 内的调用合并为一次 `eth_call`，每批最多 40 项，各项独立成功或失败，返回为空视为失败。结果用 LRU 缓存（最多 500 个池子）。命中缓存时 SHALL 随成交提供币对，未命中时 SHALL 先提交成交并显示“池 #前6位 · 识别中”，同时在后台识别币对。识别与位数查询合用每 30 秒最多 8 次批量请求的额度；额度不足时整批延后，不丢项。Multicall3 不可用时，本次会话退回逐项 `eth_call`，额度为每 30 秒 8 次识别和 12 次位数查询。暂时失败（网络、限流）MUST NOT 缓存，可在后续额度内重试。识别完成后 SHALL 更新招牌、流水和已打开的详情卡；识别失败或额度不足时显示“池 #前6位”。招牌价格 SHALL 由 sqrtPriceX96 换算；白名单代币（USDC、EURC、cirBTC、WETH）显示名称和单位，其他代币只显示地址缩写和不带单位的比值，MUST NOT 展示非白名单代币的名称或符号。

#### Scenario: cirBTC/USDC
- **WHEN** 读到池子 `0x82916bee…` 的成交
- **THEN** 招牌显示“cirBTC / USDC”和换算后的价格

#### Scenario: 后台识别币对
- **WHEN** 查询返回的成交未命中币对缓存
- **THEN** 成交立即显示池编号和“识别中”，后续查询按正常间隔运行
- **AND** 币对返回后，招牌、流水和已打开的详情更新，成交数保持原值

#### Scenario: 未知代币
- **WHEN** 一个池子的 token1 不在白名单内
- **THEN** 招牌只显示该代币的地址缩写，不读取也不显示它的名称或符号

#### Scenario: 批量识别
- **WHEN** 30ms 内有 6 个未知 V3 池子需要识别
- **THEN** 只发出 1 次对 Multicall3 的 `eth_call`，包含 12 项 `token0()`/`token1()` 调用

#### Scenario: Multicall3 不可用
- **WHEN** 对 Multicall3 的调用返回 `0x`
- **THEN** 本次会话改为逐项 `eth_call`，识别仍可完成

### Requirement: 一夜与夜市榜单
系统 SHALL 以 30 分钟为“一夜”，按整半点对齐。换夜时生成“夜市榜单”（1200×675）：成交榜、涨跌榜、新开摊位、最忙的一分钟，以及网址、网络、区块范围、非官方声明和“不构成交易建议”。生成时 MUST NOT 发出网络请求。

#### Scenario: 换夜
- **WHEN** 时间走过整点或半点
- **THEN** 记分牌清零，上一夜的榜单可以打开

### Requirement: 夜市 HUD、场景与调试
系统 SHALL 显示记分牌（成交笔数、成交额（以 USDC 计，只统计含 USDC 的池子）、最热摊、涨幅最大摊、本夜剩余时间）、流水、摊位详情（价格走势、成交流水、主要交易地址）。详情卡字段包括：池子（币对、费率、v3 或 v4 式）、方向与金额、成交价、发起方、交易哈希。场景是灯笼街（湿石板路反射灯笼），高档 ≤280 draw call、≤30 万三角面。系统 SHALL 用 WebAudio 合成人声鼎沸（随热度变化）与火花噼啪。系统 SHALL 提供 `window.__debug.venue('bazaar')`，返回本夜统计、摊位数、币对缓存数、专属查询状态和渲染统计。链上文本 MUST NOT 写入 innerHTML。

#### Scenario: 默认机位与成交流水
- **WHEN** 1440×900 视口打开夜市流水或详情
- **THEN** 顾客分布于两侧摊前，街心路面连续可见；最近两块摊牌避开 HUD 和画面边缘，四排内的摊牌可读
- **AND** 流水、详情和跑马灯用基础代币名称或地址缩写描述买卖，流水显示 USDC 侧金额，无 USDC 侧时显示“—”

#### Scenario: 预算
- **WHEN** 1440×900 高档停在夜市默认机位，摊位 16 个
- **THEN** `__debug.place().render.calls` ≤ 280，`triangles` ≤ 300000

### Requirement: 夜市街陈设第二轮
夜市的夜市街 SHALL 按本次变更补齐陈设：
- 熟食类摊位加蒸汽（低成本精灵或粒子，持续袅袅），部分摊位加铁锅、蒸笼、串架等道具。
- 地面加零星水洼（复用售货机巷的水洼做法，倒映灯笼）、井盖和摊位间的塑料凳、小方桌。
- 两侧墙面加晾衣绳、空调外机和竖向小招牌（只写“夜宵”“糖水”“烧烤”这类通用字样）。
- 牌坊下加两只石狮或一对灯柱。
陈设 MUST 是程序化几何体，MUST NOT 出现真实品牌。由陈设触发的小动作 MUST 只对应真实链上事件，背景陈设和背景角色 MUST NOT 可点击、MUST NOT 进入流水或统计。

#### Scenario: 默认机位可读
- **WHEN** 桌面 1440×900 高档进入 `?place=bazaar`，面板展开
- **THEN** 新增陈设在默认机位可见，标牌文字完整可读，主体不被右侧面板遮挡

#### Scenario: 背景陈设不可点击
- **WHEN** 用户点击新增的背景陈设或背景角色
- **THEN** 不打开详情卡，流水和记分牌没有变化

