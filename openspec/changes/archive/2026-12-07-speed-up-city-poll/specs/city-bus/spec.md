## MODIFIED Requirements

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
