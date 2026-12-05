## 1. 测试样本与对拍基准

- [x] 1.1 用只读公共 RPC 抓取少量主网日志样本，存放在 `tests/fixtures/city/`，至少包含：
  - 一笔 FX 结算交易的全部日志（FxEscrow 事件，加上由 FxEscrow 转出的 USDC 和 EURC 转账）；
  - 一笔 x402 型授权代付；
  - USDC 的 Mint 和 Burn 各一笔；
  - 一段连续 30 个区块的合并查询原始返回。

  抓样本的脚本放在 `tools/`，请求必须串行，间隔至少 300 ms；样本只用于测试。
- [x] 1.2 从现有 `feed.js` 中把"日志 → transfers/picked"的处理抽成纯函数 `legacyFeedReducer`，放在 `tests/helpers/`，作为对拍的基准实现。

## 2. 纯函数模块

- [x] 2.1 `src/city/registry.js`：
  - 按网络维护合约表和事件表，填入 design D2/D3 中 9 个 topic0 的完整哈希；
  - 主网含 USDC、EURC、FxEscrow，测试网含 USDC、EURC；
  - 导出 `buildL0Filter(net)`，过滤条件超过 20 个地址或 10 个 topic0 时自动拆分。
- [x] 2.2 `src/city/classify.js`：
  - 实现 D4 的 12 种 kind；
  - 校验规则复用 `parse.js`；
  - `dropped` 按 unknown / invalid / zero 分别计数。
- [x] 2.3 `src/city/assemble.js`：实现 D5 的 `fx.settle`（汇率）、`x402`、`mint` / `burn`（crossChecked）、`whale`（三档，EURC 用汇率折算或 1.08 兜底）。
- [x] 2.4 `src/city/heat.js`：
  - 60 秒速率、30 分钟半衰期的 EWMA 基线、ratio、lastAt；
  - 前 5 分钟用 `CITY_BASELINE` 作种子。
- [x] 2.5 `src/city/budget.js`：令牌桶（1.2 个/秒，突发 3，L0 优先于 receipt），以及降级阶梯的状态机：
  - 3 / 6 / 12 / 30 秒四档；
  - 连续 5 次成功回退一档；
  - 间隔加 ±300 ms 抖动；
  - 页面在后台时 15 秒一次。
- [x] 2.6 在 `src/config.js` 新增：`CITY_BASELINE`、`EURC_FALLBACK_RATE = 1.08`、巨鲸阈值、令牌桶参数、降级间隔。注释用中文。

## 3. 总线与接线

- [x] 3.1 `src/city/bus.js`：
  - 轮询改用 `setTimeout` 链，保留 `inFlight` 锁；
  - 每轮发 1 次 `eth_blockNumber` 和 L0 合并查询；
  - 球场通路只取 USDC Transfer，交给原有的 parseLog → seen → pickTop；
  - 其余日志依次经过 classify、assemble、heat，用单独的去重集合；
  - 广播 `city:events`、`city:heat`、`city:status`；
  - 统计字节数和 `skippedBlocks`。
- [x] 3.2 `src/chain/feed.js` 改为委托 bus：`createFeed(net)` 和 `start/stop/poll/status/state` 对外不变，`transfers` / `picked` / `feed:status` 的语义也不变。
- [x] 3.3 `src/chain/receipt.js` 改为走令牌桶（receipt 优先级），缓存和失败重试的行为不变。
- [x] 3.4 `src/main.js` 的 `window.__debug` 增加 `city()`，返回 design D8 列出的字段。

## 4. 测试

- [x] 4.1 `tests/city-classify.test.mjs`：覆盖 12 种 kind、仿冒代币、格式非法、金额为 0、测试网缺少 FxEscrow。
- [x] 4.2 `tests/city-assemble.test.mjs`：
  - FX 结算汇率（样本 148.63 / 137.30 → 1.082520）；
  - x402 配对成功与不配对两种情况；
  - Mint / Burn 的 crossChecked；
  - 巨鲸三档，以及 EURC 的估算标记。
- [x] 4.3 `tests/city-heat.test.mjs` 和 `tests/city-budget.test.mjs`：
  - 冷启动种子；
  - 速率窗口；
  - 429 导致降级、连续 5 次成功后恢复；
  - 后台间隔；
  - 令牌桶优先级。
- [x] 4.4 `tests/city-replay.test.mjs`：同一份 30 个区块的样本，`legacyFeedReducer` 和新总线产出的 transfers（含 onPitch）、picked 必须逐项相等。
- [x] 4.5 `tests/city-filter.test.mjs`：
  - 主网 L0 恰好 3 个地址、9 个 topic0；
  - 构造 11 个 topic0 时拆成 2 个请求；
  - 过滤条件里没有 `0xffff…fffe`。
- [x] 4.6 扩展 `tests/e2e.mjs`，新增断言：
  - 主网运行 30 秒内，平均每 3 秒的 RPC 请求数 ≤ 2；
  - `__debug.city().avgBytes` ≤ 4096；
  - `counts['usdc.transfer']` > 0；
  - 原有的全部断言继续通过，包括 emptyFeed 路由下的进球用例。

## 5. 验收与收尾

- [x] 5.1 `npm test` 全部通过；`E2E_LIGHT=1 npm run e2e` 全部通过（主网只跑短时轮询，跳过大范围历史扫描的 1d、1e，并报告主网请求数与字节）；日志输出到 `log/`。
- [x] 5.2 本地观察 3 分钟（主网测试只用小数据量），用 `__debug.city()` 记录：计数、平均字节数、是否出现过降级；`fx.settle` 约每小时十余笔，3 分钟内未必出现，未出现时以真实样本 `tests/fixtures/city/fx-settle.json` 的汇率为准并如实注明；结果写进本变更的 `notes.md`。
- [x] 5.3 代码自查：
  - 文件里不出现私钥或 API key；
  - 不读取 `0xffff…fffe`；
  - 不往 innerHTML 写入任何链上数据；
  - 没有新增依赖；
  - 注释和日志都用中文。
