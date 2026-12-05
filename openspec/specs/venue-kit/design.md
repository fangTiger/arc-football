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
