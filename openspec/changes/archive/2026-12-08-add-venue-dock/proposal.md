# Change: 港口区新场所“流动性码头”

## Why
港口区能进去的只有大桥（跨链桥）和灯塔，地图上的集装箱堆场一直只是布景。主网 12-08 实测：DEX 的加减流动性（往交易池存钱、从交易池撤钱）约每分钟 2 次，10 分钟内加 9 次、撤 12 次，分布在约 10 个交易池。现有场所都没有演这类事件。夜市演的是池子里的“成交”，码头演的是池子的“库存”进出，和港口堆场的意象正好对上。用户 12-08 确认开工。

## What Changes
- 新场所 `dock`（流动性码头 / Liquidity Dock），属港口区，地图入口就是现有集装箱堆场。
- 数据：
  - 读三类池级事件：Uniswap V4 PoolManager 的 `ModifyLiquidity`，以及 V3 型池子（含 Slipstream）的 `Mint` 和 `Burn`。
  - 流动性变化为 0 的事件（结算手续费）跳过。
  - 实时轮询间隔 12 秒；进场回填 15 分钟，≤60 KB、≤4 次请求。
  - 交易对复用夜市的交易池缓存。V4 的交易对和金额从交易回执里该池的代币进出推出，走共享回执缓存，限速；V3 金额直接取事件里的 amount0 和 amount1。
- 场景：夜间集装箱码头。
  - 一艘靠泊的支线货轮、一台岸边起重机，堆场按交易池分区，每区立一块交易对名牌。
  - 加流动性：起重机从船上吊一只集装箱放进该池分区。
  - 撤流动性：起重机从该池分区吊一只箱子上船。
  - 彩色箱只代表本时段的数据，灰色箱是布景。
  - 集装箱可点击，打开详情。
- HUD：
  - 记分牌：加次数、撤次数、净箱数、最忙交易池、时段剩余；
  - 流水记录；
  - “堆场”分页：各交易池加、撤、净数；
  - 详情卡：交易对、V3 或 V4、方向、金额（未知时显示“—”）、操作地址、交易链接；
  - 一段中性的说明文字解释什么是流动性，不含任何投资建议。
- 交易解剖：这三类事件归到 `dock` 场所。
- 地图：港口区加上码头名牌和读数。

## Capabilities
### New Capabilities
- `venue-dock`：流动性码头。
### Modified Capabilities
- `city-map`：港口区新增可进入的场所。
- `tx-anatomy`：加减流动性事件归入码头。

## Impact
- 新增 `src/venue/dock/`。
- 修改：
  - 注册与地图：`src/venue/registry.js`、`src/world/catalog.js`、`places.js`、`controls.js`、`readouts.js`、`src/scenes/city.js`；
  - 文案与声音：`i18n`、`src/audio/sound.js`；
  - 数据与解剖：`src/venue/city-samples.js`、`src/venue/bazaar/pairs.js`（回执推交易对，加流动性版本）、`src/chain/anatomy.js`。
- 网络：实时约 4 KB/分钟，回填 ≤60 KB；V4 回执每笔约 6 KB，走 receipt 优先级并限速。
