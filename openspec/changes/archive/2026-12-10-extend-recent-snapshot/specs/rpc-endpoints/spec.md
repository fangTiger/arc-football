## MODIFIED Requirements
### Requirement: 近期快照只读代理
代理 SHALL 仅接受 `GET /api/recent?map` 或单一 `venue` 参数。白名单包括发射台、跨链桥、邮局、码头、交易所、造币厂、金库、汇兑所、灯塔、售货机巷、夜市、钥匙铺、金店、公寓楼、开发者工坊、借贷行、代理人事务所和链上画廊。代理 SHALL 使用官方主网公共 RPC 的服务端固定规则查询日志，目标约 10 分钟（1,200 块），明细按场所设置条数、字节与日志请求额度，先到为止。任何单场所 MUST NOT 超过 320 KB 上游响应字节和 4 次日志请求。响应 SHALL 给出完整连续覆盖的实际起止区块、时间和分钟数。地图 MAY 用更少的日志请求计算该场所的短窗口，邮局计收寄件，交易所计成交，覆盖不足一分钟 MUST NOT 返回笔数。地图响应的 gzip 大小 MUST NOT 超过 10 KB。地图 SHALL 并行扫描各场所，实例上游最多同时处理 2 个请求，发送间隔至少 350 毫秒。

#### Scenario: 地图聚合达到内部截止时间
- **WHEN** 地图请求达到约 4 秒且仍有场所正在扫描
- **THEN** 响应 SHALL 返回已完成场所的覆盖和计数，未完成场所标为 `unavailable`
- **AND** 此次部分响应 SHALL 使用 `no-store`，扫描 SHALL 在后台继续，并让同实例地图和场所请求复用结果

#### Scenario: 半页与事件封顶
- **WHEN** 交易所只完成同页的一组过滤器，或完整页的事件总数超过上限
- **THEN** 交易所半页 MUST NOT 推进覆盖，超事件上限的完整页 SHALL 从最老的完整区块裁剪

#### Scenario: 同一实例重复请求
- **WHEN** 同一实例收到同一场所或地图的并行请求
- **THEN** 请求 SHALL 共享进行中的扫描，上游并发 SHALL 不超过 2，代理处理 SHALL 在 8 秒内结束

#### Scenario: 上游限流或错误
- **WHEN** 上游返回 429
- **THEN** 实例 SHALL 熔断 30–60 秒，优先返回最多 5 分钟的最后成功快照
- **AND** 错误响应 SHALL 设置 `Cache-Control: no-store`，单场所成功响应或无不可用项的地图响应 SHALL 设置 `Cache-Control: public, max-age=0, must-revalidate` 和 `Vercel-CDN-Cache-Control: public, s-maxage=120, stale-while-revalidate=180`

