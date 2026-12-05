# place-routing 技术设计

本能力和 `city-map` 在同一个变更 `add-city-map` 中设计和实现，完整技术设计见 `openspec/specs/city-map/design.md`。与本能力相关的决策：

- **D2 引擎单例与场景契约**：全站一个 WebGL2 上下文和一套后期链。场景实现 `mount / suspend / resume / dispose / update / tick`，宿主只有一个 RAF 循环，挂起的场景以 4 Hz 调用 `tick`。
- **D3 路由**：`src/place/router.js` 的纯函数 `parse` / `serialize`，处理 `place`、`focus` 和旧参数兼容，用 `pushState` / `popstate` 管理历史。
- **D4 首页与 Esc**：`/` 仍是球场。“返回城市”这层 Esc 只在本次会话是从地图进入球场时生效。
- **D8 挂起与显存**：桌面端场景常驻；移动端离开 60 秒后释放，任何设备离开 5 分钟后释放；共享渲染目标永不释放。
- **回滚**：`CITY_ENABLED=false` 时一律按球场处理。
- 代码：`src/place/{host,router,transition,quality}.js`、`src/render/{engine,dual-pass}.js`、`src/main.js`。
