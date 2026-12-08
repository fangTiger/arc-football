# rpc-endpoints Specification

## Purpose
TBD - created by archiving change rpc-failover. Update Purpose after archive.
## Requirements
### Requirement: 公共节点池
系统 SHALL 在主网使用由 Arc 文档列出、无需密钥的公共节点组成的节点池：官方 `https://rpc.mainnet.arc.io`，以及备用节点 dRPC `https://rpc.drpc.mainnet.arc.io`、Blockdaemon `https://rpc.blockdaemon.mainnet.arc.io`、QuickNode `https://rpc.quicknode.mainnet.arc.io`。测试网 MUST 只使用官方节点。

#### Scenario: 测试网
- **WHEN** 以 `?net=testnet` 打开
- **THEN** 所有 RPC 请求都发往官方测试网节点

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

### Requirement: 节点冷却
节点返回 HTTP 429、`-32005`、5xx，或出现网络错误、超时后 SHALL 冷却 60 秒；连续 3 次失败 SHALL 冷却 5 分钟。冷却中的节点不接收请求。`__debug.rpcPool()` SHALL 报告各节点的请求数、失败数和冷却截止时间。“关于”页 SHALL 说明只读请求可能发往这些公共节点。

#### Scenario: 备用节点限流
- **WHEN** dRPC 返回 429
- **THEN** 60 秒内不再向 dRPC 发请求，改用下一个备用节点

