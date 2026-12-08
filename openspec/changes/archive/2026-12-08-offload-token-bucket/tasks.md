## 1. Implementation
- [x] 1.1 rpc-pool.js：`request` 支持 `gate`，仅在发往官方节点前调用（含 singleAttempt 与回退官方的路径）；rpc.js 透传
- [x] 1.2 backfill.js：历史页改用 `gate` 领令牌，链头页与 `eth_blockNumber` 不变
- [x] 1.3 multicall.js / pairs.js：批次与单次补查的全局令牌改为 `gate`，自身批次限额不变
- [x] 1.4 单测：历史页有备用节点时不等令牌；备用节点用尽回官方时等令牌；链头页仍先领令牌；批次同理
- [x] 1.5 主网短测：交易所 15 秒时回填完成、行情格有数据（审查方完成）
