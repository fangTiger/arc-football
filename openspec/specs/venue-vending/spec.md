# venue-vending Specification

## Purpose
TBD - created by archiving change add-venue-vending. Update Purpose after archive.
## Requirements
### Requirement: 投币出货映射
每一笔 `x402` 事件 SHALL 映射为一次出货：顾客（付款方）走到对应的售货机，跑腿员投币，机器出货。售货机按本营业时段收款方出现次数排名：前 3 名各占一台，其余归杂货机，每 10 分钟按真实时钟重排。系统 MUST NOT 把背景路人画成交易顾客：背景路人只经过巷口或驻足看机器屏，不投币、不触发出货、不带交易高亮、不可点击。每个动作 MUST 带 `ref` 和 `reason`，reducer MUST 是纯函数，同一 ref 只计一次。

#### Scenario: 一笔授权代付
- **WHEN** 总线广播一笔付款方 A、收款方 B、0.0085 USDC 的 `x402`，B 是本时段出现最多的收款方
- **THEN** 1 号售货机出货 1 次，顾客的上衣、裤子、肤色、发色和身高由 A 的地址哈希决定，同一付款方重访的外观一致，价签显示 0.0085

#### Scenario: 背景路人
- **WHEN** 5 分钟没有 x402
- **THEN** 巷口仍有路人经过，但没有机器出货，流水不变

### Requirement: 排队、熟客与价签
同一机器 5 分钟内 ≥10 次时，系统 SHALL 在门口显示队伍（人数 = min(6, 次数 − 9)）。同一付款方本页第 5 次购买起 SHALL 成为熟客，头顶显示星标。价签为该机器最近一笔金额；`priceTag` 为 true 时 SHALL 标“疑似按次计费”。

#### Scenario: 熟客
- **WHEN** 付款方 A 本页第 5 次购买
- **THEN** A 的小人头顶约 0.35 米处出现轻微旋转的小星标，详情卡标“熟客（第 5 次）”

### Requirement: 跑腿员识别
打开详情卡时，系统 SHALL 按需读取 1 次 `eth_getTransactionByHash` 以获得代发方，经令牌桶，按交易哈希缓存（最多 200 条）。读到前显示“通用跑腿员”。同一交易第二次打开详情卡时 MUST NOT 再发请求。

#### Scenario: 缓存
- **WHEN** 用户两次打开同一笔交易的详情卡
- **THEN** 只发出 1 次 `eth_getTransactionByHash`

### Requirement: 营业时段与营业小票
系统 SHALL 以 60 分钟为一个营业时段，按整点对齐。换时段时生成“营业小票”报告卡（1200×675，中央是竖版小票）：机器销量排行、价位分布、最常客、新顾客数、营业额，以及网址、网络、区块范围和非官方声明。生成时 MUST NOT 发出网络请求。

#### Scenario: 换时段
- **WHEN** 时间走过整点
- **THEN** 记分牌清零，上一时段的营业小票可以打开

### Requirement: 进场数据
第一次进入售货机巷时，系统 SHALL 先回放总线留存的 `x402`，再回填留存之前、最近 60 分钟内的授权代付：先读 USDC 的 AuthorizationUsed，再按授权人分组（每组 ≤10 个）读对应的 Transfer 并配对。回填总计 MUST NOT 超过 6 个请求、80 KB；超限时保留已配对的部分，HUD 注明“回填不完整”。

#### Scenario: 回填预算
- **WHEN** 用户打开页面后立即进入售货机巷
- **THEN** 回填请求 ≤6 次、≤80 KB，流水里有最近 60 分钟的出货记录或写明 0 条的原因

### Requirement: 售货机巷 HUD 与详情
系统 SHALL 显示以“售货机巷 · 第 N 时段”为标题的记分牌（售出次数、营业额、独立顾客数、最热机器、平均间隔、时段剩余时间）、流水、跑马灯和机器详情页（该收款方最近交易、价位直方图、顾客构成）。详情卡字段包括：付款方、收款方、金额（6 位小数）、nonce、代发方、交易哈希，以及固定说明“EIP-3009 授权代付，常见于 x402；无法判断付款方是人、脚本还是 AI；Gateway 批量结算的小额支付看不到单笔”。界面 MUST NOT 写任何服务商名，MUST NOT 把付款方描述为 AI 或 agent。链上文本 MUST NOT 写入 innerHTML。

#### Scenario: 说明文字
- **WHEN** 用户打开任一详情卡
- **THEN** 卡片包含上述固定说明，且没有“AI 支付”“agent 支付”字样

### Requirement: 霓虹窄巷场景、声音与调试
售货机巷 SHALL 是霓虹窄巷：湿地面反射霓虹、3 台售货机加 1 台杂货机、机身屏实时显示售出数和价签。两侧外墙 SHALL 有消防梯、雨水管、空调外机、多层窗户和电表箱，巷道 SHALL 有中性小招牌、架空线缆、灯串、积水、井盖和生活道具。远处楼顶、薄雾、蒸汽和滴水表现夜巷的纵深。同屏最多 12 个顾客。高档 ≤220 draw call、≤20 万三角面。系统 SHALL 用 WebAudio 合成投币叮当、出货咚声和霓虹嗡嗡，进出时交叉淡化 600 ms。系统 SHALL 提供 `window.__debug.venue('vending')`，返回时段、记分、机器分配、跑腿员缓存数、回填状态、渲染统计。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在售货机巷默认机位
- **THEN** `__debug.place().render.calls` ≤ 220，`triangles` 在 80,000–150,000 之间，帧时间中位数 ≤ 12 ms

