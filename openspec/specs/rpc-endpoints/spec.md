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

### Requirement: 近期快照只读代理

代理 SHALL 仅接受 `GET /api/recent?map` 、`GET /api/recent?curve=` 、`GET /api/recent?curve=latest` 或单一 `venue` 参数。白名单包括发射台、跨链桥、邮局、码头、交易所、造币厂、金库、汇兑所、灯塔、售货机巷、夜市、钥匙铺、金店、公寓楼、开发者工坊、借贷行、代理人事务所和链上画廊。代理 SHALL 使用官方主网公共 RPC 的服务端固定规则查询日志，目标约 60 分钟（7,200 块），明细按场所设置条数、字节与日志请求额度，先到为止。任何单场所 MUST NOT 超过 320 KB 上游响应字节和 4 次日志请求。场所扫描 SHALL 按日志密度选用页宽，响应 SHALL 给出完整连续覆盖的实际起止区块、时间和分钟数。超过 65 分钟时按真实链上时间裁剪最早区块。服务端继续支持 map scope，页面无需调用。map scope MAY 用更少的日志请求计算该场所的短窗口，邮局计收寄件，交易所计成交，覆盖不足一分钟 MUST NOT 返回笔数。地图响应的 gzip 大小 MUST NOT 超过 10 KB。map scope SHALL 并行扫描各场所，实例上游最多同时处理 2 个请求，发送间隔至少 350 毫秒。

#### Scenario: 地图聚合达到内部截止时间
- **WHEN** 地图请求达到约 4 秒且仍有场所正在扫描
- **THEN** 响应 SHALL 返回已完成场所的覆盖和计数，未完成场所标为 `unavailable`
- **AND** 至少有一个有效项时 SHALL 返回缓存成功响应，扫描 SHALL 在后台继续，并让同实例地图和场所请求复用结果。没有任何有效项时响应 MUST NOT 缓存

#### Scenario: 半页与事件封顶
- **WHEN** 交易所只完成同页的一组过滤器，或完整页的事件总数超过上限
- **THEN** 交易所半页 MUST NOT 推进覆盖，超事件上限的完整页 SHALL 从最老的完整区块裁剪

#### Scenario: 同一实例重复请求
- **WHEN** 同一实例收到同一场所或地图的并行请求
- **THEN** 请求 SHALL 共享进行中的扫描，上游并发 SHALL 不超过 2，代理处理 SHALL 在 8 秒内结束

#### Scenario: 上游限流或错误
- **WHEN** 上游返回 429
- **THEN** 实例 SHALL 熔断 30–60 秒，优先返回最多 5 分钟的最后成功快照
- **AND** 错误响应 SHALL 在浏览器与 CDN 缓存头设置 `no-store`。有效 HTTP 200 SHALL 设置 `Cache-Control: public, max-age=0, must-revalidate` 和 `Vercel-CDN-Cache-Control: public, s-maxage=60, stale-while-revalidate=86400`

### Requirement: 城市分钟活动曲线

`GET /api/recent?curve=` SHALL 提供近 60 分钟每分钟的场所计数及限量事件摘要。响应经 gzip 压缩后 MUST 不超过 15 KB。摘要 MUST 只包含场所、类型、金额或金额档位、时间与等级，禁止包含地址和交易引用。使用抽样的响应 MUST 带有 `sampled: true`。

#### Scenario: 首次请求和增量更新

- **WHEN** 函数实例首次处理曲线，或实例缓存达到约 60 秒需要更新
- **THEN** 首次按链上时间扫描一小时，后续仅扫描新区块并裁剪过期数据
- **AND** 并行请求复用同一次刷新，成功响应使用与 map 相同的缓存头，失败响应使用 `no-store`

#### Scenario: 首次曲线仍在准备

- **WHEN** 曲线请求到达且当前实例及区域缓存均没有可用的完整曲线，或 `curve=latest` 暂无足够新鲜的曲线
- **THEN** 服务 SHALL 在后台启动或继续扫描，并响应 HTTP 503
- **AND** 响应 MUST 同时提供 `Retry-After`、两级 `no-store`、`warming: true` 和近似进度百分比，不包含部分分钟桶

#### Scenario: 稀疏场所全量读取

- **WHEN** 扫描窗口内的可配置全量场所，或刷新时扫描新增区块
- **THEN** 服务 SHALL 用该场所自身的近期过滤器读完整区间，超过响应字节上限或读取失败时二分可拆分范围
- **AND** 全量计数 MUST 使用权重 1 并排除同场所的抽样计数，符合既有规则的事件 SHALL 从全量日志参与每分钟摘要排序
- **AND** 响应 SHALL 通过可选的 `exact` 列表标识全量场所，繁忙场所 SHALL 继续抽样

#### Scenario: 冷启动和稳态的节点选择

- **WHEN** 服务端有 Alchemy 密钥且当前无可用曲线
- **THEN** 冷启动及其断点续扫 SHALL 优先使用 Alchemy，曲线请求间隔约 250 毫秒，最多同时发出两条
- **AND** 稳态增量 SHALL 优先使用公共节点并沿用原节奏，公共节点重试用尽后可用 Alchemy 兜底
- **AND** 没有密钥时以及地图和场所快照的读取 SHALL 使用公共节点，密钥 MUST 仅在服务端使用并且不得出现在响应、错误或日志

#### Scenario: Alchemy 冷却与预算

- **WHEN** Alchemy 返回限流，或实例在过去一小时已经向 Alchemy 发出 400 次曲线请求
- **THEN** 服务 SHALL 在冷却期或预算用尽时转入公共节点队列，不再向 Alchemy 发出曲线请求

#### Scenario: 读取失败或上游限流

- **WHEN** 曲线扫描中的一次 RPC 读取失败并适用重试策略
- **THEN** 服务 SHALL 通过原队列限速退避重试，并在收到 429 或 -32005 时遵守共享冷却期
- **AND** 本轮时间预算不足时结束扫描，保留已读取进度

#### Scenario: 恢复扫描与裁剪过期数据

- **WHEN** 同一实例再次请求曲线且存在仍有效的断点
- **THEN** 服务 SHALL 从未完成的读取继续，并补上续扫时新增长的区块、裁剪过期秒桶，仅发布完整曲线
- **AND** 断点超过十分钟、链头退回或比原目标前进超过半个窗口时重新确定扫描范围

#### Scenario: 可用的旧曲线刷新失败

- **WHEN** 现有曲线需要刷新且本轮刷新失败
- **THEN** 普通曲线请求 SHALL 在旧曲线仍符合旧读上限时返回该曲线。实例首次收到请求也可从同区域缓存读取上一份有效曲线，并继续后台扫描
- **AND** 复取地址 `curve=latest` SHALL 只接受链头和生成时间均在约两分钟内的完整曲线，在普通 CDN 缓存键重新写入旧曲线时仍可读取已完成更新

### Requirement: 合并读取场所近期快照

代理 SHALL 接受单独的 `GET /api/recent?venue=all`，返回各场所的近期快照及各自的连续覆盖区间。

合并请求 SHALL 与地图快照共用同一轮场所填充：
- 实例缓存为空时，代理先完成或等待这一轮填充，再组装响应；
- 有效期内的重复请求 MUST NOT 再发起上游 RPC。

合并请求 SHALL 给同轮扫描最多约 18 秒，并使用单场所的 CDN 缓存策略。成功响应 MUST 包含发射台。其他场所仍缺时，前端可回退单场所请求。

压缩体积：大于 300 KB gzip 时，SHALL 优先保留最近的完整区块。

#### Scenario: 冷实例收到合并请求

- **WHEN** 服务端实例没有任何场所缓存
- **THEN** 代理按地图填充轮次取得场所快照后返回
- **AND** 有效期内再次请求不发起新的上游 RPC

#### Scenario: 部分场所暂不可用

- **WHEN** 填充轮次截止时仍在进行，且有非发射台场所尚不可用
- **THEN** 代理返回含发射台的可用快照，并省略其他缺失场所
- **AND** 若发射台没有可用快照，响应 MUST NOT 缓存

#### Scenario: 合并响应超过压缩预算

- **WHEN** 可用快照合并后 gzip 超过 300 KB
- **THEN** 代理移除较早的完整区块，并收窄对应的覆盖区间，优先保留发射台

