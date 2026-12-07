# chain-feed Specification

## Purpose
TBD - created by archiving change arc-night-stadium. Update Purpose after archive.
## Requirements
### Requirement: 只读公开 RPC
系统 SHALL 只通过公开 JSON-RPC 读取 Arc 链上数据，MUST NOT 连接钱包、签名或发送交易，代码中 MUST NOT 出现任何私钥。默认读主网，网址参数 `?net=testnet` 时读测试网。

#### Scenario: 默认主网
- **WHEN** 用户打开页面且网址不带 `net` 参数
- **THEN** 系统向 `https://rpc.mainnet.arc.io` 发请求，浏览器链接指向 `https://explorer.arc.io/tx/`

#### Scenario: 切换测试网
- **WHEN** 网址带 `?net=testnet`
- **THEN** 系统向 `https://rpc.testnet.arc.io` 发请求，浏览器链接指向 `https://testnet.arcscan.app/tx/`

### Requirement: 小数据量轮询
系统 SHALL 默认每 3 秒轮询一次，每轮只发 1 次 `eth_blockNumber` 和 1 次合并的 `eth_getLogs`（合并查询的组成见 city-bus 的「首批合并查询」需求），区块范围最多为最近 30 个区块。系统 MUST NOT 读取 `0xffff…fffe` 的镜像事件。球场只使用其中 USDC 合约 `0x3600…0000` 的 Transfer 事件：每轮从中挑金额最大的 3 笔进入上场队列（平均仍为每 6 秒 6 笔），队列最多保留 12 笔，超出时丢弃最旧的。金额为 0 的转账忽略。对同一段区块，合并查询之后球场收到的 `transfers` 与 `picked` MUST 与只查 USDC Transfer 时完全一致。

#### Scenario: 每次挑 3 笔
- **WHEN** 一次轮询读到 10 笔金额大于 0 的 USDC 转账，以及若干 EURC 和 FxEscrow 事件
- **THEN** USDC 转账中金额最大的 3 笔按区块和日志序号排序后进入队列，其余 7 笔只用于计数和看台闪光；EURC 和 FxEscrow 事件不进入 `transfers` 和 `picked`

#### Scenario: 队列上限
- **WHEN** 队列已有 12 笔，又加入 3 笔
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

### Requirement: 数据校验
系统 SHALL 只接受格式合法的日志：交易哈希为 `0x` 加 64 位十六进制，topics 至少 3 个，data 为十六进制。不合法的日志 MUST 被丢弃，且不得进入任何 innerHTML。

#### Scenario: 异常日志
- **WHEN** RPC 返回一条交易哈希不是 64 位十六进制的日志
- **THEN** 该日志被丢弃，不计数也不展示

### Requirement: 窗口统计
系统 SHALL 用轮询中已经读到的全部转账（而非仅上场的转账），统计最近 10 分钟的流转金额和笔数，并根据区块高度随时间的增长实测平均出块时间。统计 MUST NOT 产生额外的 RPC 请求。

#### Scenario: 10 分钟滑动窗口
- **WHEN** 一笔转账在 10 分钟前被读到
- **THEN** 它不再计入"最近 10 分钟"的流转金额和笔数

### Requirement: 按需读取手续费
系统 SHALL 只在用户打开某笔转账的详情卡时，调用一次 `eth_getTransactionReceipt` 计算手续费（gasUsed × effectiveGasPrice ÷ 10^18，单位 USDC），结果按交易哈希缓存。

#### Scenario: 打开详情卡
- **WHEN** 用户第一次打开某笔转账的详情卡
- **THEN** 卡片先显示"读取中"，收据返回后显示手续费；再次打开同一笔时直接使用缓存，不再发请求

#### Scenario: 收据读取失败
- **WHEN** 收据请求失败或超时
- **THEN** 手续费一栏显示"暂不可用"，卡片其余内容正常显示

