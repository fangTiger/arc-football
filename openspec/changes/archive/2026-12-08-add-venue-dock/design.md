# Design: 流动性码头

## 数据
| 事件 | topic0 | 方向 | 金额 |
|---|---|---|---|
| V4 `ModifyLiquidity(bytes32 indexed id, address indexed sender, int24 tickLower, int24 tickUpper, int256 liquidityDelta, bytes32 salt)`，地址 `V4_MANAGER` | `0xf208f491…` | `liquidityDelta` 正为加、负为撤 | 从回执里与 V4_MANAGER 之间的代币 Transfer 推出 |
| V3 `Mint(address sender, address indexed owner, int24 indexed tickLower, int24 indexed tickUpper, uint128 amount, uint256 amount0, uint256 amount1)` | `0x7a53080b…` | 加 | amount0 / amount1 |
| V3 `Burn(address indexed owner, int24 indexed tickLower, int24 indexed tickUpper, uint128 amount, uint256 amount0, uint256 amount1)` | `0x0c396cd9…` | 撤 | amount0 / amount1 |

- 查询用 `topics: [[MODIFY_V4, MINT_V3, BURN_V3]]`，不加地址过滤。这三个签名都只属于集中流动性池，误伤面小。
- `liquidityDelta`、`amount` 为 0 的事件是在结算手续费，不算加减，直接丢弃。12-08 实测 39 条里有 18 条这类记录。
- 回执里原生 USDC 的 Transfer 出现在 `USDC_NATIVE_LOG`，只在解码时换成 USDC，查询过滤条件里不出现它。
- 交易对：
  - V3 池用 `getBazaarPairs(net).resolve({ version: 'v3', pool })`，两次 eth_call 后缓存。
  - V4 池先查共享缓存（夜市成交时可能已经认出来了）；查不到时用回执推出：回执里与 V4_MANAGER 之间有非零 Transfer 的两种代币。`receiptPair` 只认 Swap 日志，所以新增一个流动性版本，同时返回两种代币的净进出金额。
  - 回执走 `getReceipt` 共享缓存、receipt 优先级，每 30 秒最多 6 笔。超限的进入补查队列，按分区优先顺序在后续额度里补查，优先查当前独立分区，再按最新流水补查“其他”区。V3 遇到共享池缓存额度不足时也保留待查。补查成功后同步更新同池交易的币对并刷新名牌、流水、堆场分页和详情，V4 金额只归到对应交易。仍然失败时，交易对显示池编号缩写、金额显示“—”。

## 场景（对齐 2026-12-05 场所细节设计的 8 层精细度）
- 机位：从堆场陆侧高处斜看码头，画面左侧是水面和靠泊货轮，中间是岸边起重机，右侧和前景是堆场分区。
- 分区：按本时段活跃度取前 6 个交易池，各占一个分区，第 7 区放“其他”。每区一块发光名牌写交易对，比如 `cirBTC / USDC`。集装箱颜色由交易对哈希决定，同池同色。
- 堆高（12-08 主网实测后修订）：同一个池子常被机器人加了又撤，净值多为 0，按净值堆箱会让堆场空着。所以改成每区两堆：实心彩色箱等于加的次数，只有框架的空箱等于撤的次数，每堆最多 16 只。名牌写“加 N · 撤 M · 净 K”，净值为负时显示红色。
- 动作：
  - 起重机一个循环约 3 秒。门架沿码头轨道平移到目标吊运位，小车沿跨越货轮与堆场的臂架横移；钢缆和吊具负责提放。
  - 加流动性从船舱吊至分区彩箱堆，落箱后彩箱计数加 1。撤流动性从分区交接位吊回船舱，落箱后空框计数加 1，彩箱仍记录历史加仓次数。
  - 同时只演一笔，队列超过 8 笔时循环缩短到约 1.2 秒，超过 24 笔时多出的只更新堆高、不演动作。
  - 回填与 `animate === false` 只更新堆高，不演。
- 布景包括带舷窗、驾驶楼窗灯和甲板灯的靠泊货轮、成行的船舱与堆场布景箱、冷藏箱插电架、系缆桩和护舷、高杆灯与地面光斑、沿车道往返的跨运车与集卡、闸亭以及水面倒影与远处航标。
- 点击彩色箱或空箱框，打开该池最近一笔的详情。
- 预算：高档 ≤220 次绘制、≤20 万三角面。

## HUD
- 记分牌：加流动性次数、撤流动性次数、净箱数、最忙交易池、时段剩余。
- 流水：时间、加或撤、交易对、金额、版本。
- 分页“堆场”：交易池列表，含加、撤、净值，点击行打开详情。
- 说明：“流动性是存进交易池、供别人兑换的两种代币。存入叫加流动性，取回叫撤流动性。这里只展示链上记录，不构成任何建议。”

## 地图
- `LAYOUT` 新增 `{ id: 'dock', district: 'harbor', pos: 堆场中央, status: 'live', clear: 0 }`，保留堆场布景。名牌、读数（mapSample）、点击进入与其他场所一致。
- 港口区区域点击仍按原逻辑处理，码头名牌本身是进入点。
