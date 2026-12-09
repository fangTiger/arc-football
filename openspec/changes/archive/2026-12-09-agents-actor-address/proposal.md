# Change: 代理人事务所详情卡补齐地址（与其他场所一致）

## Why
12-09 用户反馈：“资料变更怎么没有地址？需要显示出来与其他所有模块保持一致”。现状：事务所详情卡只有“所有者”一栏，且是缩写，不能复制也不能查地址；资料变更（MetadataSet / MetadataUpdate / URIUpdated）、评价、验证事件则一律显示“—”。主网抽样确认 MetadataSet 只索引 agentId 和键名，MetadataUpdate 没有索引字段，日志里本来就没有地址，需要读交易发起人。

## What Changes
- 所有事务所事件的详情卡都有“操作地址”：交易发起人（tx.from），打开详情卡时按需读取 `eth_getTransactionByHash`（每笔只读一次、缓存、离场取消），读取中显示“查询中…”，失败显示“—”并可在下次打开时重试。
- 日志里带地址的事件额外显示角色地址：登记显示“代理所有者”（Registered 的 owner，改为完整地址），评价类显示“评价人”（NewFeedback 等的 clientAddress 索引字段，若存在），验证类显示“验证方”（索引字段，若存在）。按主网实际 topics 解析，没有就不显示。
- 详情卡加“注册表合约”地址（身份 / 声誉 / 验证三个注册表之一）。
- 所有地址字段走通用字段：完整地址、复制、查地址（场所内打开查地址面板）；交易哈希可点击。
- 流水列表和地图标签不增加地址；不改统计、规则和回填请求。

## Capabilities
### Modified Capabilities
- `venue-agents`：事务所 HUD 与报告——详情卡地址字段。

## Impact
- 代码：`src/venue/agents/filters.js`、`hud.js`、`index.js`（参考 `src/venue/launchpad/` 的 sender 按需读取写法），单元测试与 e2e。
- 网络：仅在用户打开详情卡时每笔多 1 个 `eth_getTransactionByHash`。
