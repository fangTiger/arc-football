## MODIFIED Requirements

### Requirement: 小数据量轮询
系统 SHALL 默认每 6 秒轮询一次，每轮只发 1 次 `eth_blockNumber` 和 1 次合并的 `eth_getLogs`（合并查询的组成见 city-bus 的「首批合并查询」需求），区块范围最多为最近 30 个区块。系统 MUST NOT 读取 `0xffff…fffe` 的镜像事件。球场只使用其中 USDC 合约 `0x3600…0000` 的 Transfer 事件：每轮从中挑金额最大的 6 笔进入上场队列，队列最多保留 12 笔，超出时丢弃最旧的。金额为 0 的转账忽略。对同一段区块，合并查询之后球场收到的 `transfers` 与 `picked` MUST 与只查 USDC Transfer 时完全一致。

#### Scenario: 每次挑 6 笔
- **WHEN** 一次轮询读到 10 笔金额大于 0 的 USDC 转账，以及若干 EURC 和 FxEscrow 事件
- **THEN** USDC 转账中金额最大的 6 笔按区块和日志序号排序后进入队列，其余 4 笔只用于计数和看台闪光；EURC 和 FxEscrow 事件不进入 `transfers` 和 `picked`

#### Scenario: 队列上限
- **WHEN** 队列已有 12 笔，又加入 6 笔
- **THEN** 队列保留最新的 12 笔

#### Scenario: 回放对拍
- **WHEN** 用同一份主网日志样本，分别交给旧的单一查询处理逻辑和新的合并查询处理逻辑
- **THEN** 两者产出的 `transfers`（包括 `onPitch` 标记）和 `picked` 内容与顺序完全一致

### Requirement: 轮询不重叠且有超时
系统 SHALL 保证同一时刻最多只有一次轮询在进行；单个 RPC 请求 MUST 在 8 秒内超时。轮询失败时状态显示「连接失败，重试中」，并在下一个周期重试。下一个周期的间隔由 city-bus 的「请求预算与限流降级」需求决定，默认 6 秒，限流时放慢。

#### Scenario: RPC 变慢
- **WHEN** 上一次轮询还没返回，又有一次轮询被触发（包括手动调用 `poll()`）
- **THEN** 系统跳过这一次，不会重复读取同一批区块

#### Scenario: 请求超时
- **WHEN** RPC 超过 8 秒没有响应
- **THEN** 请求被中止，rpcOk 变为 false，下一个周期重试

#### Scenario: 限流时放慢
- **WHEN** 轮询收到 `-32005` 错误
- **THEN** 状态显示「连接失败，重试中」，下一轮间隔放慢到约 12 秒，而不是继续每 6 秒重试
