## MODIFIED Requirements

### Requirement: 首批合并查询
系统 SHALL 在每轮主轮询中只用一次 `eth_getLogs` 读取首批合约的事件。地址为 USDC `0x3600000000000000000000000000000000000000`、EURC 和 FxEscrow（按网络从 registry 取），topic0 为 Transfer、Mint、Burn、AuthorizationUsed，以及 FxEscrow 的 6 个事件（TradeRecorded、TakerFunded、MakerFunded、MakerDelegateFunded、FeesProcessed、TradeStatusChanged），共 10 个。一次过滤条件 MUST NOT 超过 20 个地址或 10 个 topic0；如果超出，系统 SHALL 拆成多个请求并在控制台告警。registry 中没有收录的地址（例如测试网的 FxEscrow）SHALL 直接省略，不得报错。

此外，系统 SHALL 每 2 轮主轮询发出 1 次跨链查询：地址为 TokenMessengerV2、MessageTransmitterV2、GatewayWallet、GatewayMinter，只按地址过滤，不加 topic。跨链查询使用独立游标，一次最多查 60 个区块，跳过的块数累计到 `city:status.skippedBridgeBlocks`。registry 没有收录跨链地址的网络 SHALL 不发跨链查询。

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
