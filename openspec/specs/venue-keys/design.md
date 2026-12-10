## Decisions

### D1 场所专属查询
- `defineVenue({ liveQuery })`：resume 时启动一个独立循环。每轮复用城市总线最近观察到的块号，按场所的独立游标查询，每轮最多 30 块。夜市和钥匙铺各每 12 秒 1 次，每轮只提交 1 个合并过滤条件。挂起或销毁时中止查询。
- 令牌桶：新增优先级 `venue`，排在 L0 和 receipt 之后、backfill 之前。全局降级等级 ≥1 时，两处场所的间隔均增至 24 秒。令牌桶每分钟约有 30 次请求额度，常驻轮询已用约 24 次，因此两处场所各自每轮只发 1 个日志请求。
- 解析：各场所自带 `parse(log)`，不进入城市总线的分类（避免把 DEX 全量灌进总线和留存）。场所之间要联动的，由场所自己向总线广播轻量提示事件（`keys.hint`），不广播原始数据。
- 地图抽样 `mapSample`：城市挂载后，每 120 秒在已声明的场所之间轮流发 1 次 `eth_getLogs`（最近 20 块），只更新该场所的地图热度和悬停卡数字（标“抽样”）。页面在后台时暂停。每次抽样使用该场所与专属查询相同的 1 个合并过滤条件，计数时也校验地址与事件签名的组合。

### D2 夜市
- 每 12 秒按 `{ topics: [[SWAP_V4, SWAP_V3]] }` 查询 1 次。RPC 过滤不限地址，解析 v4 式日志时只接受池管理器（`0x8366a39c…`），v3 式仍不限地址。
- 池子：v3 式以地址为键；v4 式以 poolId 为键。币对按需读取，使用令牌桶 `receipt` 优先级和 500 项 LRU 缓存。命中缓存直接带上币对，未命中先提交成交（`pair: null`），以“池 #前6位 · 识别中”展示。每轮按池去重，最多识别 8 个新池子，每 30 秒最多提交 8 次识别 RPC。后台完成后以 `{ kind: "pair", pool, pair }` 更新摊位招牌、流水和已打开的详情卡。
  - v3：`eth_call` 读 `token0()` / `token1()`；
  - v4：对该 poolId 第一次看到的成交，读 1 次 `eth_getTransactionReceipt`。在同一交易里，取转入或转出池管理器的 Transfer 日志对应的两种代币；日志地址为 `0xffff…fffe` 时视为原生 USDC。识别不出就显示“池 #前6位”。
  - 12-06 核实：主网 `eth_getLogs` 的区块范围上限在 2 万到 3 万块之间（3 万和 5 万都报 “requested range too large”）。按 Initialize 分段查，最多只能覆盖约 6 万块，大部分池子查不到，所以改用收据。样本见 `tests/fixtures/city/bazaar-keys.json` 的 `v4SwapReceipt`：6 条日志，转入和转出池管理器的两条 Transfer 分别来自原生 USDC 和 1 个代币。
- 价格：sqrtPriceX96 → price = (sqrtPriceX96 / 2^96)^2 × 10^(dec0 − dec1)，小数位数按白名单取。收到原生 USDC 的池子按 18 位计量，ERC-20 USDC 仍按 6 位计量。含未知代币的币对以原始比值显示，不标单位。
- 白名单依据：USDC 和 EURC 的地址与 6 位小数见 `src/city/registry.js` 的主网表。cirBTC（`0x171a4217b86a807a64eb94757db6849fb4bdbaa0`，8 位）和 WETH（`0x128cc466b61f542da60c70e3aa11c10e19b84edb`，18 位）见 `prototype/city-concept/probe/city.mjs` 的地址与小数位表，地址亦与 `tests/fixtures/city/bazaar-keys.json` 的 `v3Pairs` 一致。
- 方向：基础资产按白名单优先级确定（cirBTC > WETH > EURC > 其他），计价资产为 USDC；amount 的正负号决定是买入还是卖出。
- 场景：
  - 灯笼街，最多 16 个摊位，其余合并为“小摊群”；
  - 每个摊位：棚子、灯笼串（亮度）、招牌（Canvas 文字，显示币对与价格）、火花（GPU 粒子）；
  - 人潮小人复用 `createWorker`，总量 ≤40；
  - 湿石板路反射灯笼。
  - 预算：≤280 draw call、≤30 万三角面。
- 周期“一夜”30 分钟：成交榜、涨跌榜、新开摊位、最忙的一分钟。

### D3 钥匙铺
- 每 12 秒按 `{ address: [USDC, EURC, PERMIT2], topics: [[APPROVAL, PERMIT2_APPROVAL]] }` 查询 1 次。解析时 ERC-20 Approval 只接受 USDC、EURC，Permit2 Approval 只接受 Permit2。
- 额度：无限 = 2^256−1（ERC-20）或 2^160−1（Permit2）。齿数 = clamp(⌈log10 额度⌉, 1, 12)，无限为万能钥匙。Permit2 的 expiration 为 0 或已过期时，沙漏为空。
- 被授权方墙：本时段次数前 8 名挂门牌；已知角色来自 `REGISTRY`、`ROLES`，以及夜市已识别的池子和池管理器地址。
- 联动：spender 是 FxEscrow 时，广播 `keys.hint { place:'fx' }`；是池管理器或 v3 池子时，广播 `{ place:'bazaar', pool }`。地图与对应场所闪一下，所有提示共用 10 秒节流。池管理器授权只能定位到夜市，`pool` 此时为池管理器地址。
- 场景：
  - 老式钥匙铺：柜台、磨钥机（火花）、挂满钥匙的墙（InstancedMesh，钥匙上限 300，超出的循环覆盖最旧的）、回收桶、店主；
  - 预算：≤220 draw call、≤20 万三角面。
- 说明：附“如何查看和撤销授权”的通用说明，只链接区块浏览器，本站不连钱包。

### D4 地图外观（地标）
- 代码：`src/venue/keys/exterior.js` 的 `buildKeys`，经 `src/world/exteriors.js` 注册；风格遵循 `src/world/look.js` F 方案（暖金主色、楼体偏深、霓虹克制）。
- 体量：黄铜与暗木的两层锁匠工坊，双层拱窗陈列锁具，铜檐、台阶与门前光池；屋顶黄铜压顶女儿墙、暖金灯线、铜色基座和带灯帽的支架托起巨型钥匙，最高点为钥匙描边约 41.92 米。
- 钥匙：发光黄铜主体 + `钥匙暖金描边`（挂在外观根组，随主体进入远景合批，远景保留轮廓）+ `钥匙柔光`（近景细节组）。`钥匙流光` 共用一条小贴图沿钥匙长轴移动 UV，基底约 0.55、峰值约 1.35；`activity(level)` 按场所活跃度调亮度，减少动态效果时定格。
- 远近：近景细节组由 `createVenueLod` 控制，远景只保留静态合批轮廓；装饰实例不参与射线拾取，低档省略门前人群。
