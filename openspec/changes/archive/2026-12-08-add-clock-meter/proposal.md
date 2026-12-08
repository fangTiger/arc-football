# Change: 钟楼的“区块电表”

## Why
钟楼现在只显示区块高度和数据说明。Arc 用 USDC 付 gas，出块情况和手续费是这座城最底层的链上信息。12-08 主网实测：一次 `eth_feeHistory`（120 个块、带小费分位）约 9 KB，基础费固定 20 gwei，平均每块用掉的 gas 不到上限的 1%，约四分之一是空块，小费在 0 到 10 gwei 之间。这些数字可以直接告诉用户：这条链现在有多忙、转一笔大概花多少钱。

## What Changes
- 钟楼面板在“现在”下面新增“区块电表”：
  - 最近 120 个块（约 1 分钟）的用量条形图，每块一根，高度按 gasUsedRatio；
  - 空块占比和平均占用率；
  - 基础费，以及小费的中位数和 90 分位（gwei）；
  - “按当前价格，10 万 gas ≈ X USDC”，X = 10 万 × (基础费 + 小费中位数) / 1e18。
- 只有钟楼面板打开、页面在前台、没有降级时才读：每 15 秒一次 `eth_feeHistory(120, latest, [50, 90])`，走令牌桶 `ambient` 优先级。面板打开期间，城市雾直接取这次结果的最近 10 个块，原来每 60 秒一次的雾请求同期暂停，不叠加。
- 数据只存在内存里，面板关掉就停止读取。

## Capabilities
### Modified Capabilities
- `city-map`：钟楼新增区块电表。

## Impact
- 代码：新增 `src/world/fee-meter.js`（纯函数汇总）与单元测试；修改 `src/scenes/city.js`（读取调度、雾共用结果）、`src/world/labels.js`（面板渲染）、`src/world/hud*.css`、`src/world/i18n-city-common.js`。
- 网络：面板打开时每分钟约 4 × 9 KB；面板关闭时与现在相同。
