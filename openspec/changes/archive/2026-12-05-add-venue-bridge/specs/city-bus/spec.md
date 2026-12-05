## MODIFIED Requirements

### Requirement: 首批合并查询
系统 SHALL 在每轮主轮询中只用一次 `eth_getLogs` 读取首批合约的事件。地址为 USDC `0x3600000000000000000000000000000000000000`、EURC 和 FxEscrow（按网络从 registry 取），topic0 为 Transfer、Mint、Burn、AuthorizationUsed，以及 FxEscrow 的 5 个事件，共 9 个。一次过滤条件 MUST NOT 超过 20 个地址或 10 个 topic0；如果超出，系统 SHALL 拆成多个请求并在控制台告警。registry 中没有收录的地址（例如测试网的 FxEscrow）SHALL 直接省略，不得报错。

此外，系统 SHALL 每 2 轮主轮询发出 1 次跨链查询：地址为 TokenMessengerV2、MessageTransmitterV2、GatewayWallet、GatewayMinter，只按地址过滤，不加 topic。跨链查询使用独立游标，一次最多查 60 个区块，跳过的块数累计到 `city:status.skippedBridgeBlocks`。registry 没有收录跨链地址的网络 SHALL 不发跨链查询。

#### Scenario: 主网首批查询
- **WHEN** 主网页面进行一轮不含跨链查询的轮询
- **THEN** 本轮恰好发出 1 次 `eth_blockNumber` 和 1 次 `eth_getLogs`，后者的 `address` 包含 USDC、EURC、FxEscrow 三个地址，`topics[0]` 包含上述 9 个哈希

#### Scenario: 跨链查询节奏
- **WHEN** 主网页面在等级 0 下连续轮询 60 秒
- **THEN** 跨链 `eth_getLogs` 约 5 次，每次的 `address` 恰好是 4 个跨链合约，且没有 `topics`

#### Scenario: 过滤条件超限
- **WHEN** registry 生成的过滤条件有 11 个 topic0
- **THEN** 系统拆成 2 个请求，并输出一条中文告警，不发出会触发 `-32012` 的请求

#### Scenario: 测试网缺少 FxEscrow
- **WHEN** 网址带 `?net=testnet`
- **THEN** 查询只包含测试网 USDC 和 EURC，fx 类事件计数为 0，页面不报错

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

### Requirement: 请求预算与限流降级
系统 SHALL 为每个网络维护一个令牌桶（每秒 0.5 个，突发容量 3），主轮询、跨链查询和详情卡请求共用。主轮询优先，一轮内的 `eth_blockNumber` 与首批 `eth_getLogs` 只申请 1 次令牌；跨链查询另申请 1 次，优先级与主轮询相同。遇到 `-32005`、HTTP 429 或超时时，系统 SHALL 按以下规则放慢主轮询：60 秒内出现 1 次限流或 2 次超时进入等级 1，间隔 12 秒；之后每再限流一次升一级，等级 2 为 30 秒，等级 3 为 60 秒。连续 5 次成功后回退一级。等级 0 的间隔为 6 秒。跨链查询的间隔始终为主轮询的 2 倍。每次间隔叠加 ±300 ms 的随机抖动。页面在后台时主轮询间隔为 30 秒，回到前台后立即补一轮。两轮之间的区块差超过 30 时，系统仍只查最近 30 个区块，并在 `city:status.skippedBlocks` 中累计跳过的块数。

#### Scenario: 被限流后降级
- **WHEN** 主轮询收到 HTTP 429
- **THEN** 下一轮间隔变为约 12 秒，跨链查询间隔约 24 秒，`city:status.level` 为 1，`feed:status.rpcOk` 为 false

#### Scenario: 恢复
- **WHEN** 处于等级 1 时连续 5 轮成功
- **THEN** 回到等级 0，间隔恢复为约 6 秒

#### Scenario: 后台标签页
- **WHEN** 页面切到后台
- **THEN** 主轮询间隔变为 30 秒；回到前台时立即发起一轮
