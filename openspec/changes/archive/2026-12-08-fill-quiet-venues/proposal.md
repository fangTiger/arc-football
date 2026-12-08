# Change: 金店、公寓楼不再“空场”

## Why
12-08 场所巡检时，金店和公寓楼一进门全是 0，流水显示“本时段没有记录”，看起来像坏了。12-08 主网抽样（约 6000 个区块、55 分钟）查清了原因：
- 金店：cirBTC/USDC 两个池子约 590 笔成交（约 10 笔/分钟），但成交只更新金价牌，不进流水和记分牌。按现在的口径，同期只有 2 笔“过户”，铸造和销毁都是 0。
- 公寓楼：EntryPoint 约 139 次 UserOperation（约 2.5 次/分钟）、20 次 AccountDeployed，但进场时不回读，只从当前区块开始计数，所以刚进去必然是 0。

## What Changes
- 金店：成交（池子 Swap）进入流水、跑马灯和记分牌。流水行标出买入或卖出、cirBTC 数量和成交价，记分牌新增“成交”笔数。过户、铸造、销毁的口径不变。
- 金店：进场时小额回填最近 10 分钟的池子成交（只查两个池子的 Swap topic），上限 80 KB、最多 4 次请求。
- 公寓楼：进场时小额回填最近 10 分钟的 EntryPoint 事件，上限 60 KB、最多 4 次请求。窗户、住户和记分牌直接按回填结果呈现，不补播动画。
- 两处的回填都只在主网、只在场所前台时进行，复用现有的 `src/venue/backfill.js`，只存在内存里。

## Capabilities
### New Capabilities
（无）

### Modified Capabilities
- `venue-gold`：成交进入流水和记分牌；增加进场回填。
- `venue-apartments`：增加进场回填。

## Impact
- 代码：`src/venue/gold/{config,rules,hud,copy}.js`、`src/venue/apartments/config.js`，以及对应的单元测试。
- 网络：每次进场额外读取 ≤80 KB（金店）或 ≤60 KB（公寓楼），各 ≤4 次请求；同一页回到场所时从上次游标续读，不重复回填。
