# Change: 发往备用节点的请求不占官方节点令牌

## Why
12-09 主网短测：进入交易所后，回填要 10–11 秒才完成（第 10–21 秒），15 秒时行情格仍为 0。每页 `eth_getLogs` 只用约 0.1 秒，可每页发出前都要从网络令牌桶（每秒 0.8 个，城市主轮询和场所实时查询共用）领一个令牌，页间等了约 1.2 秒。令牌桶本来是为了不压垮官方公共节点；比链头早 20 块以上的历史页和 `eth_call` 已经优先发往备用节点，备用节点另有每 30 秒 6 次的限额，不该再排官方节点的队。

## What Changes
- 节点池的 `request` 新增可选的 `gate`（异步函数）：只有请求最终发往官方节点时才先 `await gate()`；发往备用节点时不调用。
- 回填：判定为历史范围（已带 `immutable: true, head`）的页，不再在发送前领令牌，改把“领 backfill 令牌”作为 `gate` 交给节点池；接近链头的页和 `eth_blockNumber` 照旧先领令牌。
- 批量查询（multicall 批次）与交易对的单次 `eth_call` 补查：同样把领令牌改成 `gate`；每 30 秒 8 批等自身限额不变。
- `singleAttempt`（严格请求上限）路径同样适用：选中官方节点时才领令牌。
- 请求次数、字节上限、备用节点每 30 秒 6 次的限额都不变；备用节点用尽或冷却时，回到官方节点并照常领令牌。

## Impact
- Affected specs: rpc-endpoints（“请求分类与分摊”需求）
- Affected code: src/chain/rpc-pool.js、src/chain/rpc.js、src/venue/backfill.js、src/chain/multicall.js、src/venue/bazaar/pairs.js；tests/rpc-pool.test.mjs、相关回填与批量查询单测
