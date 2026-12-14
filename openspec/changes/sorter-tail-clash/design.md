# 设计
完整玩法、数值、AI 参数表与验收指标见 `docs/plans/2026-12-14-mail-rush-tail-clash-design.md`，以该文档为准。

## 技术决策
- 规则层保持纯函数 `createRun / advance / summary`，固定步长 1/60，随机数只来自 state 内种子 PRNG；输入扩展为 `{ steer, boost, drift, arrivals }`（`dash` 作为 `boost` 的别名兼容一帧按下）。
- 翻车判定：每步对每辆车的车头点与其他车长龙轨迹采样点做空间网格查询（格 2 米），避免 8 车 × 80 格的 O(n²) 全扫；重生无敌期跳过判定。
- 吸信送信是逐步过程（每秒 25 封），状态 `delivering: { box, count, multiplier }`，离开光圈结束并发 `deliver` 事件。
- 手感反馈只在渲染层：规则层发事件（boostStart、driftTier、driftRelease、crash{ by, victim, letters }、burn、vacuum），渲染层做顿帧（渲染时间冻结，规则步不受影响）、震屏与慢动作（渲染插值放慢，规则层在慢动作期间按 0.35 倍推进步数，保持确定性由 driver 负责）。
