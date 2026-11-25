## MODIFIED Requirements

### Requirement: 比赛时钟与场次
系统 SHALL 把真实 5 分钟映射为比赛 90 分钟；到 90 分钟显示"终场"，停止处理新动作，6 秒后开始下一场。终场事件 SHALL 携带本场的战报快照。新一场 MUST 重置比分、统计、射门历史、球权、持球人以及战报所用的本场累积数据（进球列表、触球、号位连线、区块范围），场次编号加 1。

#### Scenario: 新一场
- **WHEN** 上一场终场 6 秒后
- **THEN** 比分为 0:0，射门历史为空，球在中圈，场次加 1，本场进球列表、触球和连线均为空

#### Scenario: 终场携带快照
- **WHEN** 比赛时钟到 90 分钟
- **THEN** `fulltime` 事件中包含与比分牌一致的战报快照

### Requirement: 调试接口
系统 SHALL 暴露 `window.__debug.state()`，至少返回 queue、lastBlock、rpcOk、seen、score、shots、lastPollCount、match、crowdLights 字段。系统 SHALL 另外提供仅供自动化测试使用的 `window.__debug.endMatch()`（只把本场时钟拨到终场，走真实的终场流程，不注入数据）和 `window.__debug.reports()`（返回保留的战报快照副本）。

#### Scenario: 自动化读取状态
- **WHEN** 测试脚本调用 `window.__debug.state()`
- **THEN** 返回包含上述字段的对象

#### Scenario: 测试快进终场
- **WHEN** 测试脚本调用 `window.__debug.endMatch()`
- **THEN** 下一帧进入终场，`window.__debug.reports()` 多出一份快照，其场次等于刚结束的场次
