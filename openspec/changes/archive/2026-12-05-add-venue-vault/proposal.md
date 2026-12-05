# Change: 金库（不夜城第七期）

## Why

Circle Gateway 的“统一余额”是 Arc 跨链流动性的另一条主干：存入、跨链转出、批处理、跨链铸入。跨链桥那一期已经把 GatewayWallet 和 GatewayMinter 加入了常驻跨链查询，而且只按地址过滤，因此 Deposited、BatchProcessed、GatewayBurned、AttestationUsed 都已经在总线里，金库不用新增任何请求。12-06 摸底：17 分钟里有 Deposited 4 次、GatewayBurned 15 次、BatchProcessed 8 次、AttestationUsed 1 次。设计依据：`docs/plans/2026-12-05-city-venues-detail-design.md` §4.1。

## What Changes

- 总线新增复合事件 `vault`：`deposit`（Deposited）、`withdraw`（GatewayBurned）、`batch`（BatchProcessed）、`credit`（AttestationUsed），并加入事件留存。
- BatchProcessed 的 3 个 indexed 参数（bytes32、address、address）用真实日志核实含义后再命名；核实不了的，详情卡只显示“批次哈希”和两个原始地址，不猜含义。
- 金库开放（`live`），场景是地下金库大厅：
  - 圆形金库门居中，门上有净流入指针；
  - 一面墙的气动管道；
  - 存款窗口、侧门车道。
- 规则：
  - 存入：胶囊从存款窗口滑进金库门；
  - 转出：胶囊被吸进气动管，从侧门变成一辆运钞车开向跨链桥；
  - 批处理：运钞车开出侧门，车身印批次哈希前 6 位；
  - 铸入：开进城的运钞车把胶囊送回金库；
  - 本页净流入 = 存入 − 转出，指针随之转动。
- 周期：营业日 60 分钟，按整点对齐；生成“金库日报”：流向桑基图（来源 → 金库 → 目的域）、最大存入和最大转出、批次统计。
- 进场：回放留存，再回填最近 30 分钟 GatewayWallet 和 GatewayMinter 的日志（只按地址过滤，≤6 个请求、≤80 KB）。
- HUD：
  - 记分牌：存入额、转出额、净流入、最热目的域、批次数；
  - 流水、跑马灯；
  - 详情卡：存款人、代币、金额、目的域与接收方、手续费、批次哈希，并说明 Gateway 统一余额，附官方文档链接；
  - 深挖：目的域流向图、与造币厂“金库调拨”的铸销配对列表。
- 声音：气动管“嗖”、金库门齿轮、运钞车引擎。
- 只做桌面网页端，不做降级。

## Capabilities

### New Capabilities
- `venue-vault`：金库的事件、规则、周期与日报、回填、HUD、场景、声音、调试。

### Modified Capabilities
- `city-map`：「场所状态与进入」中金库从 `planned` 改为 `live`。

## Impact

- 代码：`src/city/assemble.js` 或 `bridge-assemble.js`（新增 `vault` 复合事件）；新增 `src/venue/vault/`；修改 `registry.js`、`catalog.js`。
- 网络：常驻不变；进场回填一次 ≤6 个请求、≤80 KB。
