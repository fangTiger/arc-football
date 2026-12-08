## MODIFIED Requirements

### Requirement: 请求分类与分摊
以下“不变数据”的只读请求 SHALL 优先轮流发往备用节点，每个备用节点每 30 秒最多 6 次：`eth_call`、`eth_getCode`、指定哈希的 `eth_getTransactionReceipt`，以及区块号比链头早 20 块以上的 `eth_getLogs` 和 `eth_getBlockByNumber`。dRPC 免费档的 `eth_getLogs` 只接受 100 块以内的范围，日志查询 MUST NOT 发往 dRPC。备用节点返回 HTTP 层拒绝（4xx）时 SHALL 改用下一个节点，不冷却。备用节点都在冷却或都超额时，回到官方节点。`eth_blockNumber`、接近链头的 `eth_getLogs`、比赛轮询和城市总线 MUST 只走官方节点。官方节点限流或出错时，只有比链头早 20 块以上的固定区块范围 SHALL 改发备用节点。

网络令牌桶只保护官方节点：回填历史页、批量 `eth_call` 和交易对补查 SHALL 只在请求实际发往官方节点时领取令牌，发往备用节点时 MUST NOT 等待令牌。各场所自身的请求次数、字节上限和批次限额不变。

#### Scenario: 交易对识别
- **WHEN** 交易所进场后需要识别 30 个池子
- **THEN** 识别用的批量 `eth_call` 发往备用节点，官方节点只承担轮询

#### Scenario: 轮询不换节点
- **WHEN** 城市总线读取最新区块的日志
- **THEN** 请求只发往官方节点

#### Scenario: 历史回填不排官方队列
- **WHEN** 交易所回填比链头早 20 块以上的日志页，且有未超额的备用节点
- **THEN** 该页直接发往备用节点，不等待网络令牌

#### Scenario: 备用节点用尽
- **WHEN** 所有可用备用节点都已超额或冷却
- **THEN** 历史页回到官方节点，发送前照常领取令牌
