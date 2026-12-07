# city-bus Specification

## Purpose
TBD - created by archiving change add-city-bus. Update Purpose after archive.
## Requirements
### Requirement: 首批合并查询
系统 SHALL 在每轮主轮询中只用一次 `eth_getLogs` 读取首批合约的事件。地址为 USDC `0x3600000000000000000000000000000000000000`、EURC 和 FxEscrow（按网络从 registry 取），topic0 为 Transfer、Mint、Burn、AuthorizationUsed，以及 FxEscrow 的 6 个事件（TradeRecorded、TakerFunded、MakerFunded、MakerDelegateFunded、FeesProcessed、TradeStatusChanged），共 10 个。一次过滤条件 MUST NOT 超过 20 个地址或 10 个 topic0；如果超出，系统 SHALL 拆成多个请求并在控制台告警。registry 中没有收录的地址（例如测试网的 FxEscrow）SHALL 直接省略，不得报错。

此外，系统 SHALL 从第 2 轮起每 4 轮主轮询发出 1 次跨链查询（等级 0 下约每 12 秒一次，不随主轮询提速而加密）：地址为 TokenMessengerV2、MessageTransmitterV2、GatewayWallet、GatewayMinter，只按地址过滤，不加 topic。跨链查询使用独立游标，一次最多查 60 个区块，跳过的块数累计到 `city:status.skippedBridgeBlocks`。registry 没有收录跨链地址的网络 SHALL 不发跨链查询。

#### Scenario: 主网首批查询
- **WHEN** 主网页面进行一轮不含跨链查询的轮询
- **THEN** 本轮恰好发出 1 次 `eth_blockNumber` 和 1 次 `eth_getLogs`，后者的 `address` 包含 USDC、EURC、FxEscrow 三个地址，`topics[0]` 包含上述 10 个哈希

#### Scenario: 跨链查询节奏
- **WHEN** 主网页面在等级 0 下连续轮询 60 秒
- **THEN** 跨链 `eth_getLogs` 约 5 次，每次的 `address` 恰好是 4 个跨链合约，且没有 `topics`

#### Scenario: 过滤条件超限
- **WHEN** registry 生成的过滤条件有 11 个 topic0
- **THEN** 系统拆成 2 个请求，并输出一条中文告警，不发出会触发 `-32012` 的请求

#### Scenario: 测试网缺少 FxEscrow
- **WHEN** 网址带 `?net=testnet`
- **THEN** 查询只包含测试网 USDC 和 EURC，fx 类事件计数为 0，页面不报错

### Requirement: 事件分类
系统 SHALL 用纯函数 `classify` 把每条日志分类为城市事件，输出 `kind`、`id`（`交易哈希:日志序号`）、`hash`、`block`、`idx`、`address` 和 `payload`。代币身份 MUST 只按合约地址判断，MUST NOT 读取或信任链上的 symbol。格式不合法（哈希、topics、data、区块号的校验规则与 `parse.js` 一致）、金额为 0、或者地址与 topic0 的组合不认识的日志 SHALL 返回 null，并按原因计入 `dropped` 计数。

#### Scenario: EURC 转账
- **WHEN** 一条日志的地址是 EURC、topic0 是 Transfer、金额为 137.30 EURC
- **THEN** 输出 `kind` 为 `eurc.transfer`，`payload.amount` 为 137.3

#### Scenario: FxEscrow 事件
- **WHEN** 一条日志来自 FxEscrow，topic0 为 `0x27010dd9…`，`topics[1]` 为 `0x…1bda`
- **THEN** 输出 `kind` 为 `fx.step3`，`payload.tradeId` 为 7130n

#### Scenario: 仿冒代币
- **WHEN** 一条 Transfer 日志来自 registry 以外的合约，即便该合约自称 USDC
- **THEN** 返回 null，`dropped.unknown` 加 1

### Requirement: 按交易聚合复合事件
系统 SHALL 用纯函数 `assemble` 在单轮日志内按交易哈希聚合，产出以下复合事件：
- `fx.settle`：交易中有 FxEscrow 的结算类事件，且有 FxEscrow 转出的 USDC 与 EURC。字段包括两腿金额、`rate = USDC 总额 ÷ EURC 总额`（保留 6 位小数，任一腿为 0 时不计算）以及 `tradeIds`。
- `x402`：交易中有 AuthorizationUsed，且有由同一 authorizer 转出的 USDC Transfer。字段包括付款人、收款方、金额、nonce，以及辅助标记 `priceTag`。
- `mint` / `burn`：来自 USDC 或 EURC 的 Mint/Burn 事件。同一交易中有 CCTP 日志时，`reason` 为 `cctp-in` / `cctp-out`；有 Gateway 日志时为 `gateway-in` / `gateway-out`；同批无法判定时为 `pending`。如果同一交易中有对应的零地址 Transfer，`crossChecked` 为 true。
- `bridge`：交易中有 DepositForBurn、MintAndWithdraw、GatewayBurned 或 AttestationUsed 时产出。字段包括方向（`in` / `out`）、协议（`cctp` / `gateway`）、车型（`truck` / `sports` / `van`）、对端域与链名、金额、发送方、接收方，以及配对的铸造或销毁 `ref`。
- `supply.reason`：对此前以 `pending` 广播的铸造或销毁，跨链批次到达后补发判定结果；跨链游标越过其区块仍未配对时，补发 `other`。
- `whale`：USDC 或 EURC 转账折合不低于 10 万美元时产出，按 10 万、100 万、1,000 万分为 `blue`、`white`、`gold` 三档。EURC 按最近一次 `fx.settle` 的汇率折算；没有汇率时用 1.08，并标 `estimated`。

系统 MUST NOT 把 x402 事件描述为 AI 或 agent 支付。

#### Scenario: FX 结算汇率
- **WHEN** 一笔交易里 FxEscrow 转出 148.63 USDC 和 137.30 EURC，且有 `fx.step3` 事件
- **THEN** 产出 `fx.settle`，`rate` 为 1.082520

#### Scenario: x402 型授权代付
- **WHEN** 一笔交易里有 authorizer 为 A 的 AuthorizationUsed，以及 A 转给 B 的 0.0085 USDC
- **THEN** 产出 `x402`，`payer` 为 A，`payee` 为 B，`amount` 为 0.0085，`priceTag` 为 true

#### Scenario: 授权与转账不配对
- **WHEN** 交易里有 AuthorizationUsed，但没有由该 authorizer 转出的 USDC Transfer
- **THEN** 不产出 `x402`，只保留原始的 `usdc.auth` 事件

#### Scenario: 巨鲸分档
- **WHEN** 读到一笔 2,500,000 USDC 的转账
- **THEN** 产出 `whale`，`tier` 为 `white`

#### Scenario: CCTP 转出
- **WHEN** 一笔交易里有 `minFinalityThreshold` 为 1000、`destinationDomain` 为 6、金额 5,000 USDC 的 DepositForBurn，以及同额 USDC Burn
- **THEN** 产出 `bridge`（`out`、`cctp`、`sports`、链名 Base、金额 5000），同交易的 `burn` 的 `reason` 为 `cctp-out`

#### Scenario: 跨批次补发原因
- **WHEN** 主轮询先读到一笔铸造（`reason: pending`），12 秒后跨链批次读到同一交易的 MintAndWithdraw
- **THEN** 总线广播 `supply.reason`，`reason` 为 `cctp-in`

### Requirement: 热度统计
系统 SHALL 为每种事件维护最近 60 秒的速率（次/分）、以 30 分钟为半衰期的 EWMA 基线、`ratio = 速率 ÷ 基线`，以及最近一次出现的时间。页面打开前 5 分钟用配置 `CITY_BASELINE` 中的实测密度作为基线种子。统计 MUST NOT 产生额外的 RPC 请求。

#### Scenario: 冷启动
- **WHEN** 页面刚打开 1 分钟，汇兑所类事件还没出现过
- **THEN** 该类的基线等于 `CITY_BASELINE` 中的种子值，`ratio` 为 0，`lastAt` 为 null

### Requirement: 事件广播契约
系统 SHALL 在每轮轮询结束后，通过事件总线广播三个事件：`city:events`，内容是本轮新增的原始城市事件和复合事件，已去重；`city:heat`，内容是热度快照；`city:status`，内容是降级等级、当前间隔、本轮条数与字节数、跳过的区块数。同一个 `id` 的事件 MUST 只广播一次。本期 MUST NOT 新增任何界面元素来订阅这些事件。

#### Scenario: 区块范围重叠
- **WHEN** 相邻两轮读到同一条 EURC 转账
- **THEN** 它只在第一次的 `city:events` 中出现

### Requirement: 请求预算与限流降级
系统 SHALL 为每个网络维护一个令牌桶（每秒 0.8 个，突发容量 3），主轮询、跨链查询和详情卡请求共用。主轮询优先，一轮内的 `eth_blockNumber` 与首批 `eth_getLogs` 只申请 1 次令牌；跨链查询另申请 1 次，优先级与主轮询相同。遇到 `-32005`、HTTP 429 或超时时，系统 SHALL 按以下规则放慢主轮询：60 秒内出现 1 次限流或 2 次超时进入等级 1，间隔 12 秒；之后每再限流一次升一级，等级 2 为 30 秒，等级 3 为 60 秒。连续 5 次成功后回退一级。等级 0 的间隔为 3 秒。跨链查询的间隔始终为主轮询的 4 倍。每次间隔叠加 ±300 ms 的随机抖动。页面在后台时主轮询间隔为 30 秒，回到前台后立即补一轮。两轮之间的区块差超过 30 时，系统仍只查最近 30 个区块，并在 `city:status.skippedBlocks` 中累计跳过的块数。

#### Scenario: 被限流后降级
- **WHEN** 主轮询收到 HTTP 429
- **THEN** 下一轮间隔变为约 12 秒，跨链查询间隔约 48 秒，`city:status.level` 为 1，`feed:status.rpcOk` 为 false

#### Scenario: 恢复
- **WHEN** 处于等级 1 时连续 5 轮成功
- **THEN** 回到等级 0，间隔恢复为约 3 秒

#### Scenario: 后台标签页
- **WHEN** 页面切到后台
- **THEN** 主轮询间隔变为 30 秒；回到前台时立即发起一轮

### Requirement: 调试接口
系统 SHALL 提供 `window.__debug.city()`，返回降级等级、当前间隔、最近一轮的条数、字节数与耗时、平均每轮字节数、各类事件计数、`dropped` 分类计数、热度快照、累计跳过的区块数，以及最近一次 `fx.settle`。

#### Scenario: 调试查看
- **WHEN** 页面运行 30 秒后在控制台调用 `__debug.city()`
- **THEN** 返回对象中 `counts['usdc.transfer']` 大于 0，`avgBytes` 为正数

### Requirement: 事件留存
城市总线 SHALL 在内存中留存页面打开以来最近 60 分钟的复合事件（`whale`、`x402`、`mint`、`burn`、`bridge`、`fx.settle`、`supply.reason`），最多 3,000 条，超出时先丢最旧的；MUST NOT 写入任何持久存储。系统 SHALL 提供 `bus.history({ kinds, sinceMs })`，返回按区块排序的浅拷贝。场所 SHALL 在 mount 时先回放留存事件（不播放动画），再接回填与实时事件，同一 ref 只计一次。

#### Scenario: 晚进场也有数据
- **WHEN** 页面打开 20 分钟内出现 30 次巨鲸，用户此后第一次进入灯塔
- **THEN** 航海日志里有这 30 条记录，且没有播放补光动画

#### Scenario: 上限
- **WHEN** 留存超过 3,000 条
- **THEN** 丢弃最旧的事件，`bus.history().length` 为 3000

#### Scenario: 不持久化
- **WHEN** 用户刷新页面
- **THEN** `bus.history()` 为空，localStorage、IndexedDB 中没有留存事件

