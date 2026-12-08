# venue-dock Specification

## Purpose
TBD - created by archiving change add-venue-dock. Update Purpose after archive.
## Requirements
### Requirement: 流动性数据
码头 SHALL 读取 V4 `ModifyLiquidity`、V3 型池子 `Mint` 和 `Burn` 三类事件，查询条件为 `topics: [[MODIFY_V4, MINT_V3, BURN_V3]]`。流动性变化为 0 的事件 MUST 丢弃。实时轮询间隔 12 秒；进场回填最近 15 分钟，≤60 KB、≤4 次请求，回填事件只更新状态、不演动作。V3 金额取事件里的 amount0 和 amount1。V4 的交易对和金额从共享回执缓存推出：receipt 优先级，每 30 秒最多 6 笔。超出限额的事件 SHALL 排队，之后按分区优先顺序补查，补查成功后更新名牌、流水和详情；仍未查到时，交易对显示池编号缩写，金额显示“—”。查询过滤条件 MUST NOT 包含 `USDC_NATIVE_LOG`。

#### Scenario: 结算手续费不算
- **WHEN** 读到一条流动性为 0 的 V3 Burn
- **THEN** 码头不记录这条事件

#### Scenario: V4 撤流动性
- **WHEN** 读到 `liquidityDelta` 为负的 ModifyLiquidity
- **THEN** 记一次撤流动性，交易对和金额由回执推出，推不出时显示池编号和“—”

### Requirement: 码头场景
码头 SHALL 显示靠泊货轮、臂架伸到货轮上方的岸边起重机，以及按交易池分区的堆场。前 6 个活跃交易池各占一区，第 7 区为“其他”，每区有交易对名牌，写明“加 N · 撤 M · 净 K”。每区 SHALL 分两堆：
- 实心彩色箱，数量等于本时段加流动性次数；
- 只有框架的空箱，数量等于撤流动性次数。

每堆最多 16 只，超出部分只在名牌上显示数字。每次实时的加 SHALL 演一次起重机循环，把箱子从船上吊进该区彩色堆；每次撤 SHALL 演从该区把箱子吊上船，之后该区空箱框加 1。同一时刻只演一笔；队列超过 8 笔时缩短循环，超过 24 笔时多出的只更新堆高。堆场其余位置 SHALL 用灰色布景箱填满，并有照明高杆、地面光斑和跨运车，不出现大片空地。彩色箱和空箱框 SHALL 可点击打开详情。高档 ≤220 次绘制、≤20 万三角面。`__debug.venue('dock')` SHALL 报告各分区加、撤、净值，起重机阶段与队列长度。

#### Scenario: 加流动性
- **WHEN** 读到一笔实时加流动性
- **THEN** 起重机把一只该池颜色的箱子从船上吊进对应分区，分区彩色箱数加 1

#### Scenario: 机器人调仓
- **WHEN** 某池本时段加 5 次、撤 5 次
- **THEN** 该区有 5 只彩色箱和 5 只空箱框，名牌显示“加 5 · 撤 5 · 净 0”

### Requirement: 码头 HUD
HUD SHALL 提供：
- 记分牌：加次数、撤次数、净箱数、最忙交易池、时段剩余；
- 流水记录；
- “堆场”分页：各池加、撤、净值；
- 详情卡：交易对、版本、方向、金额、操作地址、交易链接；
- 中性说明文字，不含投资建议。

链上数据 MUST NOT 写进 innerHTML。

#### Scenario: 查看详情
- **WHEN** 点击一只彩色箱
- **THEN** 详情卡显示该池最近一笔加或撤的交易对、版本、方向、金额和交易链接

