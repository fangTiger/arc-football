# Change: 城市数据总线（Arc 不夜城第一期）

## Why

「Arc 不夜城」要把多种链上活动（StableFX 成交、EURC、USDC 铸造与销毁、x402 型授权代付、大额转账）分配到不同场所，但现在的轮询器只查 USDC 的 Transfer，产出的数据也只喂给球场。第一期先把数据层打好：仍然每 3 秒 2 个请求，一次合并查询拿到首批全部类型，分类、按交易聚合、算热度，再广播给订阅方。之后各场所只需订阅，不必各自轮询，以免公共 RPC 被限流（设计见 `docs/plans/2026-12-04-arc-night-city-design.md` §8、§9 第 1 期）。

## What Changes

- 新增城市总线 `src/city/`：
  - `registry.js`：按网络划分的合约表与事件表；
  - `classify.js`：纯函数，把日志分类为城市事件；
  - `assemble.js`：纯函数，把同一笔交易里的事件聚合成复合事件，包括 FX 结算（含链上成交汇率）、x402 型授权代付、铸造与销毁；
  - `heat.js`：各类事件的速率、EWMA 基线和最近一次时间；
  - `budget.js`：令牌桶和降级阶梯；
  - `bus.js`：轮询、去重和广播。
- 主轮询的 `eth_getLogs` 由「只查 USDC Transfer」改为合并查询：地址 `[USDC, EURC, FxEscrow]`，topic0 共 9 个。仍然是每 3 秒 `eth_blockNumber` 加 1 次 `eth_getLogs`。
- 球场输入语义不变：`transfers`、`picked`、`feed:status` 三个事件的内容和时序与现在完全一致，只来自 USDC 合约的 Transfer。新增的事件通过 `city:events`、`city:heat`、`city:status` 广播，本期没有任何界面订阅它们。
- 新增限流降级：识别到 `-32005` 或 HTTP 429 时，轮询间隔按 3 → 6 → 12 → 30 秒逐级放慢，连续 5 次成功后升回一级；每轮间隔加 ±300 ms 抖动。详情卡读取手续费的请求接入同一个令牌桶。
- 新增调试接口 `window.__debug.city()`：返回总线状态、各类事件计数、热度、降级等级和请求字节数。
- 不改任何界面，不新增依赖，不存储任何链上数据。

## Capabilities

### New Capabilities
- `city-bus`：城市数据总线，负责合并查询、分类、交易聚合、热度、请求预算和降级，以及对外广播的事件契约。

### Modified Capabilities
- `chain-feed`：「小数据量轮询」需求由「只查 USDC Transfer」改为「一次合并查询首批合约」，球场的输入语义不变；「轮询不重叠且有超时」需求增加限流降级时的节奏规则。

## Impact

- 代码：
  - 新增 `src/city/*.js`。
  - `src/chain/feed.js` 内部改为委托城市总线，对外接口 `createFeed(net)` 和 `start/stop/poll/status/state` 保持不变。
  - `src/chain/receipt.js` 改为经过令牌桶。
  - `src/config.js` 新增常量。
  - `src/main.js` 的 `__debug` 增加 `city()`。
- 测试：新增 `tests/city-*.test.mjs`（纯函数单测和回放对拍），并扩展 `tests/e2e.mjs` 的请求数和字节统计。
- 网络：请求次数不变；实测每轮约 3.4 KB（现在约 3.1 KB）。
- 不影响：地址查询与扫描（`scan.js`、`rpc-queue.js`、`index-source.js`）、Vercel 函数和 URL 参数。
