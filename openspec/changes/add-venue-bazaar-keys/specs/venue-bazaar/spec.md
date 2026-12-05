## ADDED Requirements

### Requirement: 摊位与成交
夜市 SHALL 把每个池子映射为一个摊位：v3 式按池地址，v4 式按 poolId。每笔 Swap SHALL 在对应摊位产生一颗火花，买入基础资产为暖色，卖出为冷色；灯笼亮度 = 该摊最近 1 分钟成交笔数；摊前人潮 = 独立地址数（总量 ≤40 个小人）。新出现的池子搭临时摊位，10 分钟无成交则收摊；摊位每 5 分钟按热度重排，最多 16 个，其余合并为“小摊群”。reducer MUST 是纯函数，每个动作带 `ref` 和 `reason`。

#### Scenario: v4 成交
- **WHEN** 专属查询读到一笔 poolId 为 P 的 v4 式 Swap
- **THEN** P 的摊位冒出一颗火花，颜色由 amount 的正负号决定，`reason` 写明方向判定

#### Scenario: 收摊
- **WHEN** 一个临时摊位 10 分钟内没有成交
- **THEN** 该摊位收摊，并从街上移除

### Requirement: 币对与价格
系统 SHALL 按需识别池子的币对：v3 式用 `eth_call` 读 `token0()`、`token1()`；v4 式对每个 poolId 读 1 次成交收据，从转入和转出池管理器的 Transfer 日志识别两种代币（`0xffff…fffe` 视为原生 USDC）。结果缓存（最多 500 个池子），查不到就显示“池 #前6位”。招牌价格 SHALL 由 sqrtPriceX96 换算；白名单代币（USDC、EURC、cirBTC、WETH）显示名称和单位，其他代币只显示地址缩写和不带单位的比值，MUST NOT 展示非白名单代币的名称或符号。

#### Scenario: cirBTC/USDC
- **WHEN** 读到池子 `0x82916bee…` 的成交
- **THEN** 招牌显示“cirBTC / USDC”和换算后的价格

#### Scenario: 未知代币
- **WHEN** 一个池子的 token1 不在白名单内
- **THEN** 招牌只显示该代币的地址缩写，不读取也不显示它的名称或符号

### Requirement: 一夜与夜市榜单
系统 SHALL 以 30 分钟为“一夜”，按整半点对齐。换夜时生成“夜市榜单”（1200×675）：成交榜、涨跌榜、新开摊位、最忙的一分钟，以及网址、网络、区块范围、非官方声明和“不构成交易建议”。生成时 MUST NOT 发出网络请求。

#### Scenario: 换夜
- **WHEN** 时间走过整点或半点
- **THEN** 记分牌清零，上一夜的榜单可以打开

### Requirement: 夜市 HUD、场景与调试
系统 SHALL 显示记分牌（成交笔数、成交额（以 USDC 计，只统计含 USDC 的池子）、最热摊、涨幅最大摊、本夜剩余时间）、流水、摊位详情（价格走势、成交流水、主要交易地址）。详情卡字段包括：池子（币对、费率、v3 或 v4 式）、方向与金额、成交价、发起方、交易哈希。场景是灯笼街（湿石板路反射灯笼），高档 ≤280 draw call、≤30 万三角面。系统 SHALL 用 WebAudio 合成人声鼎沸（随热度变化）与火花噼啪。系统 SHALL 提供 `window.__debug.venue('bazaar')`，返回本夜统计、摊位数、币对缓存数、专属查询状态和渲染统计。链上文本 MUST NOT 写入 innerHTML。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在夜市默认机位，摊位 16 个
- **THEN** `__debug.place().render.calls` ≤ 280，`triangles` ≤ 300000
