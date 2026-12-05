## Decisions

### D1 场所专属查询
- `defineVenue({ liveQuery })`：resume 时启动一个独立循环。每轮用 `eth_blockNumber` 拿区块头，与城市总线共享最近一次的块号，不重复请求；再发 1 次 `eth_getLogs`，使用自己的游标，一次最多 30 块。挂起或销毁时停止。
- 令牌桶：新增优先级 `venue`，排在 L0 和 receipt 之后、backfill 之前。全局降级等级 ≥1 时，liveQuery 间隔 × 2。
- 解析：各场所自带 `parse(log)`，不进入城市总线的分类（避免把 DEX 全量灌进总线和留存）。场所之间要联动的，由场所自己向总线广播轻量提示事件（`keys.hint`），不广播原始数据。
- 地图抽样 `mapSample`：城市挂载后，每 120 秒在已声明的场所之间轮流发 1 次 `eth_getLogs`（最近 20 块），只更新该场所的地图热度和悬停卡数字（标“抽样”）。页面在后台时暂停。

### D2 夜市
- 过滤：`[{ address: V4_MANAGER, topics: [[SWAP_V4]] }, { topics: [[SWAP_V3]] }]`，两个过滤条件分 2 次请求，或在同一轮里串行；v3 式不限地址。
- 池子：v3 式以地址为键；v4 式以 poolId 为键。币对按需读取，令牌桶 `receipt` 优先级，缓存 500：
  - v3：`eth_call` 读 `token0()` / `token1()`；
  - v4：对该 poolId 第一次看到的成交，读 1 次 `eth_getTransactionReceipt`。在同一交易里，取转入或转出池管理器的 Transfer 日志对应的两种代币；日志地址为 `0xffff…fffe` 时视为原生 USDC。识别不出就显示“池 #前6位”。
  - 12-06 核实：主网 `eth_getLogs` 的区块范围上限在 2 万到 3 万块之间（3 万和 5 万都报 “requested range too large”）。按 Initialize 分段查，最多只能覆盖约 6 万块，大部分池子查不到，所以改用收据。样本见 `tests/fixtures/city/bazaar-keys.json` 的 `v4SwapReceipt`：6 条日志，转入和转出池管理器的两条 Transfer 分别来自原生 USDC 和 1 个代币。
- 价格：sqrtPriceX96 → price = (sqrtPriceX96 / 2^96)^2 × 10^(dec0 − dec1)，小数位数按白名单取；不在白名单内的，只显示比值，不标单位。
- 方向：基础资产按白名单优先级确定（cirBTC > WETH > EURC > 其他），计价资产为 USDC；amount 的正负号决定是买入还是卖出。
- 场景：
  - 灯笼街，最多 16 个摊位，其余合并为“小摊群”；
  - 每个摊位：棚子、灯笼串（亮度）、招牌（Canvas 文字，显示币对与价格）、火花（GPU 粒子）；
  - 人潮小人复用 `createWorker`，总量 ≤40；
  - 湿石板路反射灯笼。
  - 预算：≤280 draw call、≤30 万三角面。
- 周期“一夜”30 分钟：成交榜、涨跌榜、新开摊位、最忙的一分钟。

### D3 钥匙铺
- 过滤：`{ address: [USDC, EURC], topics: [[APPROVAL]] }` 加 `{ address: PERMIT2, topics: [[PERMIT2_APPROVAL]] }`。
- 额度：无限 = 2^256−1（ERC-20）或 2^160−1（Permit2）。齿数 = clamp(⌈log10 额度⌉, 1, 12)，无限为万能钥匙。Permit2 的 expiration 为 0 或已过期时，沙漏为空。
- 被授权方墙：本时段次数前 8 名挂门牌；已知角色来自 `REGISTRY`、`ROLES`，以及夜市已识别的池子和池管理器地址。
- 联动：spender 是 FxEscrow 时，广播 `keys.hint { place:'fx' }`；是池管理器或 v3 池子时，广播 `{ place:'bazaar', pool }`。地图与对应场所闪一下，10 秒节流。
- 场景：
  - 老式钥匙铺：柜台、磨钥机（火花）、挂满钥匙的墙（InstancedMesh，钥匙上限 300，超出的循环覆盖最旧的）、回收桶、店主；
  - 预算：≤220 draw call、≤20 万三角面。
- 说明：附“如何查看和撤销授权”的通用说明，只链接区块浏览器，本站不连钱包。
