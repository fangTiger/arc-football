# venue-kit 技术设计

本能力和 `city-map` 在同一个变更 `add-city-map` 中设计和实现，完整技术设计见 `openspec/specs/city-map/design.md`。与本能力相关的决策：

- **D10 VenueKit 契约**：
  - `defineVenue()` 组装规则、周期、回填、HUD 和按需加载的室内场景；
  - 规则是纯函数 reducer，每个 action 带 `ref` 和 `reason`，`replay()` 用于样本对拍；
  - `createPeriod()` 按真实时钟对齐；
  - `drawVenueReport()` 复用战报的版式和分享；
  - HUD 只用 `textContent`；
  - `backfill()` 串行回填，带字节上限，使用令牌桶的 `backfill` 优先级；
  - `scene-kit` 复用球员骨骼做人形角色；
  - 施工中室内供尚未开放的首批场所共用。
- 进入室内的过渡：飞到建筑前 → 推近 → DualPass 交叉淡入，约 1.7 秒；返回时倒放。
- 场所精细度标尺和各场所玩法见 `docs/plans/2026-12-05-city-venues-detail-design.md`。
- 代码：`src/venue/`。

## 12-06 专属查询字节上限

夜市主网首轮查询最近 30 块，单次响应约 109 KB，随后查询 20 块仅约 16 KB。金店两个请求合计约 76 KB。成交密度会在短时间内突增，因此专属查询和地图抽样复用回填的 RPC 流式限制，默认每次最多 36,000 字节。专属查询首轮按间隔折算窗口，12 秒查约 24 块。超限时跳过整段，下一轮窗口取本轮跳过块数的一半，至少 4 块。每连续 3 轮成功后窗口翻倍，最多恢复至 30 块。流水在当前时段累计显示跳过块数，调试指标保留查询实例累计量。地图抽样超限时保留上一次读数。
