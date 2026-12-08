# Change: 交易对与代币位数改用 Multicall3 批量查询

## Why
交易所、夜市、金店、码头识别交易对和代币位数时，每一项都要发一次 `eth_call`：V3 池要 2 次，V4 池要 1 次，位数要 1 次。为了不被公共节点限流，额度设得很紧（识别每 30 秒 8 次，位数每 30 秒 12 次），导致交易所第一次进场时大屏要几十秒才陆续填满。用户 12-09 确认先做批量查询，再做多节点分摊。

公共节点按请求次数限流。Arc 主网已部署标准 Multicall3（`0xcA11bde05977b3631167028862bE2a173976CA11`，见 Arc 官方合约地址页）。12-09 实测：一次 `aggregate3` 调用返回 5 项查询结果，响应 833 字节，耗时约 1.6 秒。

## What Changes
- 新增 `src/chain/multicall.js`：调用批量器。同一网络内短时间（30ms）收集到的只读调用，合并成一次对 Multicall3 的 `aggregate3` `eth_call`。
  - 每批最多 40 项；
  - `allowFailure=true`，各项独立成功或失败；返回为空视为失败；
  - 整批请求失败时，各项都按“暂时失败”处理，可在后续额度内重试。
- `bazaar/pairs.js` 的 V3 `token0()`/`token1()`、V4 `poolKeys`、代币 `decimals()` 全部走批量器。
- 额度改为按“批量请求”计：识别与位数合用每 30 秒 8 次批量请求，每次最多 40 项。原来按单项计的两个额度取消。
- 交易所回填入账后，把回填里所有未知池子和未知代币一次性提交，按出现笔数和成交额排序，前 40 项进第一批。
- Multicall3 不可用时（合约不存在，或调用返回格式异常），本次会话退回逐项 `eth_call`，沿用原来的单项额度。
- **BREAKING**（行为）：识别额度的计量方式从“每 30 秒 8 次单项 RPC”改为“每 30 秒 8 次批量请求”。

## Impact
- Affected specs: venue-bazaar（币对与价格）、venue-exchange（行情数据、代币显示）
- Affected code: 新增 `src/chain/multicall.js`；修改 `src/venue/bazaar/pairs.js`、`src/venue/exchange/config.js`；新增与更新单测
- 网络：同样多的识别任务，请求次数约降为原来的 1/10 到 1/20。单次响应约 0.2 KB + 每项约 0.1 KB。不改变日志查询和比赛轮询。
