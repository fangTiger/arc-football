# match-engine 技术设计

- `match/rules.js`（纯函数，有单元测试）：`seat`、`teamOfAddr`、`ShotHistory`（40 笔，至少 12 笔才判射门；射门金额同样计入历史）、`classify`、`reasonText`（详情卡里的"为什么"）。
- `match/engine.js`：比赛状态机。
  - 阶段：`play` → `celebrate`（进球后 3 秒，不取新动作）→ 中圈开球 → `play`；`fulltime`（90 分钟）停止取动作，6 秒后完整重置，进入下一场。
  - 球的所有位移都由动作动画完成（`play(kind, target, {h, speed, onEnd})`），不再用 setTimeout 瞬移。扑出后执行"门将持球"动作，进球后执行"回中圈"动作。
  - 终场哨后才落地的进球只计分，不再进入庆祝和开球阶段。
  - 球员位置由外部的 `getPos(team, idx)` 提供（渲染层），引擎本身不依赖 three。
  - 发出事件：`action:start`、`action:end`、`goal`、`save`、`fulltime`、`match:reset`。
- `window.__debug.state()` 暴露队列、比分、阶段、持球人、最近一次开球的球队、帧率、绘制调用等字段，供 e2e 使用。`__debug.inject()` 仅供测试注入构造的转账（用来验证进球流程）。

## 终场战报累积（2026-11-17，add-fulltime-report-card）
- 本场额外累积进球列表、地址触球、号位连线和区块范围，`resetMatch` 时与 `seen`、`minute`、`lastKickoff` 一起重置（`seen` 从此按场计数）。
- `fulltime` 事件携带 `report` 快照；终场暂停期间落地的进球发出 `report:update`。
- `endMatch()` 只把 `S.start` 拨到 90 分钟，走真实终场流程，供 e2e 使用。详见 `openspec/specs/match-report/design.md`。
