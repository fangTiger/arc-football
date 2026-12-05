## Context

- 现状：`src/chain/feed.js` 每 3 秒发两个请求，先 `eth_blockNumber`，再对 USDC（`0x3600…0000`）的 Transfer 做一次 `eth_getLogs`，范围是最近最多 30 个区块。结果经 `bus` 广播三个事件：`transfers`（全部合法转账，带 `onPitch`）、`picked`（上场的 3 笔）、`feed:status`。实测每轮约 5 条、3.1 KB。
- 目标：「Arc 不夜城」首批场所需要 EURC、StableFX（FxEscrow）、USDC 铸造与销毁、EIP-3009 授权代付和大额转账的数据。设计文档 §8.3 给出 L0 首批查询：3 个地址、9 个 topic0。12-04 实测每轮 5.6 条、3.4 KB，最多 13 条、8 KB。
- 约束：
  - 只读公共 RPC，不存数据，不加付费组件，不新增依赖。
  - Arc 公共 RPC 单次 `eth_getLogs` 最多 20 个地址、10 个 topic0，超出时报 `-32012`（报错信息会误导人）；限流时返回 `-32005` 或 HTTP 429。
  - 球场体验和全部 URL 参数不能变。
- 分工：codex 实现，Claude 验收。

## Goals / Non-Goals

**Goals:**
- 请求次数不变，一次合并查询拿到首批全部事件。
- 球场输入（`transfers` / `picked` / `feed:status`）与现状逐字节等价，用回放对拍证明。
- 分类、交易聚合、热度都写成纯函数，用真实日志样本做单测。
- 有统一的令牌桶，限流时能逐级降级、自动恢复。
- 给后续各期场所一份稳定的事件契约（`city:events` / `city:heat` / `city:status`）。

**Non-Goals:**
- 不做任何界面，地图和场所留到第 2、3 期。
- 不接入 CCTP、Gateway、DEX、Permit2 等第二批地址（L0 扩展到 8 个地址是第 5 期的事）。
- 不做 L1/L2 抽样流、进场回填、`eth_feeHistory` 氛围数据、边缘缓存函数。
- 地址扫描（`scan.js` / `rpc-queue.js`）暂不接入令牌桶，保持现有退避逻辑，第 2 期再统一。
- 不查 receipt 去识别铸造原因：本期一律标 `pending`。

## Decisions

### D1 `createFeed` 外壳不变，内部委托给城市总线
`createFeed(net)` 的返回值（`start/stop/poll/status/state`）和三个事件保持原样，内部改为调用 `src/city/bus.js`。`main.js` 和 e2e 的调用方式都不用动。
*备选*：让球场直接订阅 `city:events`。没采用，因为要改 match-engine 的输入，回归面大。

### D2 合并查询 + 本地过滤
L0 用一次 `eth_getLogs`，`address: [USDC, EURC, FxEscrow]`，`topics: [[9 个 topic0]]`。球场那条通路只取 `address === USDC && topic0 === Transfer` 的日志，原样交给现有的 `parseLog → seen 去重 → pickTop`，所以 `transfers` / `picked` 的内容、顺序、`onPitch` 标记都与旧实现一致。其余日志交给 `classify`。
*备选*：每类单独查询。没采用，因为请求数会翻倍，违反「每 3 秒 2 个请求」。

首批 topic0（完整哈希，已用 keccak256 计算，并与链上日志核对一致）：

| 事件 | topic0 |
|---|---|
| Transfer(address,address,uint256) | `0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef` |
| Mint(address,address,uint256) | `0xab8530f87dc9b59234c4623bf917212bb2536d647574c8e7e5da92c2ede0c9f8` |
| Burn(address,uint256) | `0xcc16f5dbb4873280815c1ee09dbd06736cffcc184412cf7a71a0fdb75d397ca5` |
| AuthorizationUsed(address,bytes32) | `0x98de503528ee59b575ef0c0a2576a82497bfc029a5685b209e9ec333479b10a5` |
| TradeRecorded(uint256,bytes32) | `0x2614fcea77560c7095ea181b7f810b48af39499760aeeed440be79db28c1ba75` |
| TakerFunded(uint256,address) | `0x04a32bd17d403350ba1edad0aeac7d61f93257b8e3a8890f4308c7206efadbfe` |
| MakerFunded(uint256,address) | `0x27010dd935a76095c06a5c85372e3eeec074340c892e02dd771454c702cc7175` |
| FeesProcessed(uint256,address,uint256,uint256) | `0xaf897ce251cd696d11380febc2db1305f35441cfcf2a88c673885c643f29280d` |
| TradeStatusChanged(uint256,address,uint8) | `0x509c70ba99799df13e09af7eec0632b96e1c0d779a87d040848eaa491f05443c` |

FxEscrow 的事件名来自公开签名库，官方 ABI 还没核实（设计文档风险 R2）。所以代码里的 kind 名只描述「第几步」，展示用的文案留到第 3 期，等核实后再定。

### D3 registry：按网络写死地址，只信白名单
- `registry.js` 导出 `REGISTRY[net.key] = { contracts: {addr → {role, symbol, decimals}}, events: {topic0 → name} }`。
- 主网：USDC `0x3600…0000`、EURC `0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1`、FxEscrow `0xe2E5F173576B513d994073CCbDaCBE027d43DFe6`，都来自官方文档。
- 测试网：USDC、EURC `0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a`。FxEscrow 测试网地址在两份官方文档里不一致，本期不收录。
- 代币身份**只按地址**判断，不读 symbol。12-04 实测链上有一个仿冒的「USDC」。
- 启动时校验过滤条件：地址不超过 20 个、topic0 不超过 10 个，超出就拆成两个请求并 `console.warn`。

### D4 classify：纯函数
输入一条原始日志和 registry，输出 `{kind, id, hash, block, idx, address, payload}`，不认识或格式不对时返回 `null`。格式校验沿用 `parse.js` 的正则，金额统一转成 6 位定点（`amountRaw: bigint`、`amount: number`）。kind 一共 12 种（USDC 4 种、EURC 3 种、FX 5 种）：

- `usdc.transfer` / `usdc.mint` / `usdc.burn` / `usdc.auth`
- `eurc.transfer` / `eurc.mint` / `eurc.burn`
- `fx.step1` … `fx.step5`，依次对应 TradeRecorded / TakerFunded / MakerFunded / FeesProcessed / TradeStatusChanged，`payload.tradeId = BigInt(topics[1])`

计数器 `dropped` 按原因细分：`unknown`、`invalid`、`zero`。

### D5 assemble：按交易聚合，单轮内闭合
同一笔交易的日志一定在同一个区块里，而每轮查询覆盖的都是完整区块，所以聚合只在单轮的日志集合里做，不需要跨轮缓存。复合事件有 4 种：

- `fx.settle`：交易里有 `fx.step3` 或 `fx.step5`，并且有从 FxEscrow 转出的 USDC 和 EURC。
  - `usdcOut` / `eurcOut` 是这两腿各自的总额。
  - `rate = usdcOut / eurcOut`，两腿都大于 0 才计算，保留 6 位小数。
  - `tradeIds` 列出交易里出现的全部成交 id，以适应批量结算。
  - 实测样本：148.63 / 137.30 = 1.0825。
- `x402`：交易里有 `usdc.auth`（authorizer = A），并且有 `from === A` 的 `usdc.transfer`。按 authorizer 逐个配对，输出 `{payer, payee, amount, nonce}`。`priceTag` 在金额 ∈ {0.006, 0.0085, 0.01} 时为 `true`，只作辅助标记。
- `mint` / `burn`：来自 `usdc.mint` / `usdc.burn`（EURC 同理，带 `symbol`），`reason: 'pending'`。同一笔交易里如果有对应的零地址 Transfer，`crossChecked = true`。
- `whale`：`usdc.transfer` 金额 ≥ 10 万为 `blue`，≥ 100 万为 `white`，≥ 1,000 万为 `gold`。`eurc.transfer` 先按最近一次 `fx.settle` 的汇率折算，没有汇率时用 `EURC_FALLBACK_RATE = 1.08`，并标 `estimated`。

### D6 heat：每轮更新，不另开定时器
- 每个 kind 统计最近 60 秒的速率（次/分），基线用 30 分钟半衰期的 EWMA。
- 前 5 分钟用 `CITY_BASELINE` 作为种子（取自设计文档 §3 的实测密度）。
- `ratio = rate / baseline`。还记录 `lastAt`。
- 每轮轮询结束发一次 `city:heat`。设计文档里的「1 Hz」改为「每轮一次」，原因是没有界面订阅，不值得多开一个定时器。

### D7 令牌桶与降级阶梯
- `budget.js`：每个网络一个令牌桶，速率 1.2 个/秒，突发容量 3。优先级 `L0 > receipt`。L0 一轮的 2 个请求合起来只申请 1 次令牌，避免这一轮被拆开。
- 降级阶梯（只看 L0）：

| 等级 | 间隔 | 进入条件 |
|---|---|---|
| 0 | 3 s | 默认 |
| 1 | 6 s | 60 秒内限流 1 次，或超时 2 次 |
| 2 | 12 s | 处于等级 1 时再次限流 |
| 3 | 30 s | 处于等级 2 时再次限流 |

  - 连续 5 次成功升回一级。每次间隔加 ±300 ms 均匀抖动。
  - 页面在后台（`document.hidden`）时间隔固定为 15 s，回到前台立即补一轮。
- 轮询从 `setInterval` 改为 `setTimeout` 链，这样才能变速。`inFlight` 锁保留，手动调用 `poll()` 时仍然生效。
- 两轮之间的区块差超过 `MAX_BLOCKS`（30）时，仍然只查最近 30 块（与现状一致），并在 `city:status.skippedBlocks` 里累加跳过的块数，以便如实告知。
*备选*：降级时减少地址。本期只有 3 个地址，减了也省不下什么，所以没采用。

### D8 字节计量与调试
- 复用 `rpc(url, method, params, timeout, onBytes)`，统计每轮的响应字节数。
- `window.__debug.city()` 返回：`{level, interval, lastPoll: {logs, bytes, ms}, avgBytes, counts: {kind→n}, dropped, heat, skippedBlocks, lastSettle}`。

## Risks / Trade-offs

- [FxEscrow 事件语义没有官方确认] → kind 用中性的 `fx.stepN` 命名；`fx.settle` 的判定依赖实际的资金流（FxEscrow 转出两腿），而不是依赖事件名，名字错了也不影响汇率。
- [合并查询返回量变大，挤占球场] → 实测每轮只多约 10%；回放对拍保证球场输出不变；`seen` 去重的上限仍是 5000，只对 USDC Transfer 计数，其他事件另用一个去重集合。
- [限流误判，把正常的慢响应当成限流] → 只认 `-32005`、HTTP 429 和超时；单次失败不会连跳多级。
- [降级后漏块] → 每轮仍查最近 30 块，跳过的块数如实记录；第 2 期地图上线后再决定要不要回填。
- [测试网缺 FxEscrow] → 测试网下 fx.* 事件为 0，热度显示为 0，不报错。

## Migration Plan

1. 单测和回放对拍：用 `tests/fixtures/` 里的少量主网日志样本，对比旧实现（保留一份 `legacyFeedReducer` 作为对拍基准）和新实现的 `transfers` / `picked` 输出。
2. `npm test` 和 `npm run e2e`：e2e 新增「每 3 秒请求数 ≤ 2」「平均每轮 ≤ 4 KB」「`__debug.city()` 有计数」三条断言。
3. 先部署 Vercel 预览，观察 3 分钟 `__debug.city()`（主网测试只用小数据量），再上生产。
4. 回滚：Vercel 回滚到上一个部署；代码层面可以整体 revert。没有数据迁移。

## Open Questions

- FxEscrow 的 TakerFunded / MakerFunded 谁是 base、谁是 quote，要在第 3 期之前用 `spike-verify-onchain-semantics` 核实。本期不依赖这一点。
- EURC 大额转账折算时，汇率要不要设过期时间（比如 30 分钟内没有新成交就退回 1.08）？本期先固定为「最近一次有效汇率」，第 4 期做灯塔时再定。
