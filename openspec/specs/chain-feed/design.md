# chain-feed 技术设计

- `chain/rpc.js`：JSON-RPC POST，AbortController 8 秒超时，HTTP 非 2xx 和 RPC error 都抛出中文错误。
- `chain/parse.js`（纯函数，有单元测试）：
  - `parseLog`：校验哈希（64 位十六进制）、topics 至少 3 个、data 和区块号都是十六进制，金额为 0 时丢弃。
  - `pickTop`：取金额前 N 笔，再按区块和日志序号还原链上顺序。
  - `RollingStats`：10 分钟滑动窗口。
  - `BlockClock`：用区块高度和本地时间做线性估算，得到出块时间。
- `chain/feed.js`：
  - 每 3 秒轮询一次，靠 `inFlight` 锁保证不重叠；查询范围是 `max(lastBlock+1, head-29)` 到 `head`。
  - 用 `seen` 集合去重（上限 5000，超出后保留最近 2000）。
  - 通过事件总线发出 `transfers`（全部合法转账，带 `onPitch` 标记）、`picked`（上场转账）、`feed:status`。
- `chain/receipt.js`：按交易哈希缓存 Promise，失败时清除缓存以便重试。手续费 = gasUsed × effectiveGasPrice ÷ 10^18（Arc 用原生 USDC 付 gas，已用 `tools/probe-fee.mjs` 实测）。
- 等第一帧渲染完成再启动轮询，避免初始化阻塞主线程时首个请求被误判超时。
