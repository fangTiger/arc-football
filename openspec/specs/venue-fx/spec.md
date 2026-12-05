# venue-fx Specification

## Purpose
TBD - created by archiving change add-venue-fx. Update Purpose after archive.
## Requirements
### Requirement: 成交生命周期
系统 SHALL 按成交号把 FxEscrow 事件串成一张交易单：录单（TradeRecorded）→ 买方交付（TakerFunded）→ 卖方交付（MakerFunded 或 MakerDelegateFunded）→ 结算（同一交易内的 FeesProcessed 与 TradeStatusChanged）。各步骤可以在不同交易、不同轮次出现；缺步时 SHALL 直接推进到已观测的最后一步，详情卡对缺失的步骤标“本页未观测到”。内存中只保留最近 200 单。状态码 2 显示为“完成”，其他值显示为“状态 N”。reducer MUST 是纯函数，每个动作带 `ref` 和 `reason`。

#### Scenario: 完整生命周期
- **WHEN** 成交 7590 依次出现录单、买方交付、卖方交付、手续费、状态 2
- **THEN** 交易单依次经过 4 个柜台，结算时汇率牌翻牌，结算用时 = (结算块 − 录单块) × 出块时间

#### Scenario: 只看到后半程
- **WHEN** 页面打开后只读到成交 7585 的买方交付和结算
- **THEN** 交易单从买方交付柜台出现并完成结算，详情卡的“录单”一栏标“本页未观测到”

### Requirement: 汇率牌与 K 线
汇率牌 SHALL 显示最近一次结算的汇率（USDC ÷ EURC，6 位小数），以及本时段的开、高、低、收和 5 分钟 K 线，数据只来自链上成交。距上一笔成交 ≥3 分钟时，汇率牌 SHALL 每 20 秒回放最近 5 笔中的 1 笔，并标“回放”；回放 MUST NOT 计入任何统计。

#### Scenario: 空闲回放
- **WHEN** 已经 10 分钟没有成交
- **THEN** 汇率牌循环回放最近成交并显示“回放”角标，记分牌数字不变，并显示“距上一笔成交 10 分钟”

### Requirement: 做市席位与欧元柜台
卖方地址 SHALL 按首次出现顺序编为“席位 A/B/C…”，本页内不变，成交时天花板上对应的席位灯牌亮起。每笔 EURC 转账 SHALL 在欧元柜台门口飘过一盏带金额纸签的发光纸灯笼，沿弧线上升并淡出，≥1 万 EURC 用体积约两倍且带流苏的大灯笼；同屏最多 15 盏，超出的合并为一盏，标“+n”。

#### Scenario: 席位稳定
- **WHEN** 同一卖方先后完成 3 笔成交
- **THEN** 3 笔的详情卡都显示同一个席位号

### Requirement: 交易时段与收盘简报
系统 SHALL 以 60 分钟为一个交易时段，按整点对齐。换时段时生成“收盘简报”报告卡（1200×675）：开高低收与 K 线、VWAP、成交笔数和成交额、最大一单、各席位份额、结算用时分布、EURC 转账笔数和金额，以及网址、网络、区块范围和非官方声明。生成时 MUST NOT 发出网络请求。

#### Scenario: 无成交时段
- **WHEN** 一个时段内没有成交
- **THEN** 简报仍可生成，显示“本时段无成交”，并给出 EURC 转账统计

### Requirement: 进场回填
第一次进入汇兑所时，系统 SHALL 以 10,000 块一页回填最近 3 小时的 FxEscrow 日志（只按地址过滤），以及相关区块内转入或转出 FxEscrow 的 USDC、EURC Transfer，用来配对两腿。回填总计 MUST NOT 超过 12 个请求、80 KB；超限时保留已读部分，HUD 注明“回填不完整”并展示原因。

#### Scenario: 一进门就有成交
- **WHEN** 最近 3 小时内有 8 笔成交，用户第一次进入汇兑所
- **THEN** 流水里有这 8 笔成交，汇率牌显示最近一笔的汇率，K 线不为空

### Requirement: 汇兑所 HUD 与详情
系统 SHALL 在左上角显示带当前时段编号的记分牌（成交笔数、成交额、VWAP、最高和最低价、平均结算用时、时段剩余时间）、流水、跑马灯（最近成交与欧元柜台大额），以及深挖（汇率走势折线：1 小时或本页全部；席位视图）。交易单详情卡字段包括：成交号、报价号、录单、买方交付、卖方交付和结算的短交易哈希链接与区块、taker、maker（席位号加完整地址）、两腿金额与已观测到的付款方和收款方、汇率、手续费、状态、结算用时，以及固定说明“链上成交价，不是报价，不构成建议”。界面 MUST NOT 写任何机构名。链上文本 MUST NOT 写入 innerHTML。

#### Scenario: 详情卡
- **WHEN** 用户点击一笔已结算的成交
- **THEN** 详情卡显示上述字段，以及固定说明

### Requirement: 交易大厅场景、声音与调试
汇兑所 SHALL 是挑高交易大厅：翻页式汇率牌、4 个柜台与柜员、沿柜台传递的发光交易单、侧门欧元柜台、天花板席位灯牌。高档 ≤280 draw call、≤30 万三角面。系统 SHALL 用 WebAudio 合成翻牌咔嗒、结算铃和大厅底噪，进出时交叉淡化 600 ms。系统 SHALL 提供 `window.__debug.venue('fx')`，返回时段、记分、交易单表大小、席位表、回填状态和渲染统计。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在汇兑所默认机位
- **THEN** `__debug.place().render.calls` ≤ 280，`triangles` ≤ 300000

