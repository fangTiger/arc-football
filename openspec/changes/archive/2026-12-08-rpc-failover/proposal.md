# Change: 只读查询分摊到 Arc 文档列出的多个公共节点

## Why
所有链上请求都走 Circle 官方公共节点 `rpc.mainnet.arc.io`，限流按“节点 × 访客 IP”计算。Arc 文档的 RPC 端点页列出的主网节点里，另有 dRPC、Blockdaemon、QuickNode 三个无需密钥。12-09 实测这三个都能从浏览器跨域访问，且返回正常。用户 12-09 确认：先做 Multicall3 批量查询，再做多节点分摊。

## What Changes
- 新增节点池 `src/chain/rpc-pool.js`，主网节点按以下顺序：
  1. 官方 `https://rpc.mainnet.arc.io`
  2. dRPC `https://rpc.drpc.mainnet.arc.io`
  3. Blockdaemon `https://rpc.blockdaemon.mainnet.arc.io`
  4. QuickNode `https://rpc.quicknode.mainnet.arc.io`

  测试网只用官方节点。
- 不随时间变化的只读查询，优先分给备用节点，轮流使用，每个备用节点每 30 秒最多 6 次：
  - `eth_call`（含 Multicall3 批量）、`eth_getCode`；
  - 指定交易哈希的 `eth_getTransactionReceipt`；
  - 区块号比链头早 20 块以上的 `eth_getLogs` 和 `eth_getBlockByNumber`。

  备用节点都在冷却或都超额时，回到官方节点。
- 与链头相关的请求（`eth_blockNumber`，以及区块范围接近链头的 `eth_getLogs`、比赛轮询、城市总线）只走官方节点。官方节点返回限流（HTTP 429、`-32005`）或 5xx 时，只有“比链头早 20 块以上的固定区块范围”才改发到备用节点。
- 节点返回 429 或 5xx、网络错误、超时后冷却 60 秒；连续 3 次失败冷却 5 分钟。
- 查地址的 RPC 后备扫描、场所回填、交易对和位数识别都经过节点池。
- “关于”页的数据来源说明补一句：只读请求可能发往 Arc 文档列出的公共节点（Circle、dRPC、Blockdaemon、QuickNode）。
- `__debug.rpcPool()` 报告各节点的请求数、失败数和冷却状态。

## Impact
- Affected specs: 新增 `rpc-endpoints`
- Affected code: 新增 `src/chain/rpc-pool.js`；修改 `src/chain/rpc.js`（或其调用处）、`src/chain/multicall.js`、`src/venue/backfill.js`、`src/chain/scan.js`、关于页文案
- 网络：不增加总请求量，只是分摊到不同节点。访客的 IP 会被这些第三方节点看到，和现在直连官方节点的情况相同。
