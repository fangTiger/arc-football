# match-engine Specification

## Purpose
TBD - created by archiving change arc-night-stadium. Update Purpose after archive.
## Requirements
### Requirement: 地址分队与站位
系统 SHALL 按地址最后一位十六进制分队：奇数进青队（#2fb7a8），偶数进橙队（#f08a24）。站位 SHALL 由地址倒数第 2 到第 7 位十六进制数值对 11 取模，对应 4-3-3 阵型中的位置（0 号为门将）。零地址不属于任何队。

#### Scenario: 分队
- **WHEN** 地址为 `0x…a7`
- **THEN** 该地址属于青队

#### Scenario: 站位稳定
- **WHEN** 同一个地址多次出现
- **THEN** 它总是映射到同一队的同一个位置

### Requirement: 动作映射
系统 SHALL 把每笔上场转账映射为一个动作：从零地址转出为"界外球（铸造）"，转到零地址为"出界（销毁）"；同队之间为"传球"，转给对方队为"抢断"。

#### Scenario: 抢断
- **WHEN** 发送方属于青队，接收方属于橙队
- **THEN** 动作为抢断，球权归橙队

### Requirement: 相对射门门槛
系统 SHALL 记录最近 40 笔非铸造、非销毁的上场转账金额。至少攒满 12 笔后，如果新转账金额大于其中最大值，就判为射门；交易哈希最后一位为 0–4 时进球，否则被扑出。

#### Scenario: 射门进球
- **WHEN** 历史已有 12 笔以上，新转账金额超过历史最大值，且哈希末位为 `3`
- **THEN** 发送方所在队射门并进球，比分加 1

#### Scenario: 历史不足
- **WHEN** 历史少于 12 笔
- **THEN** 任何转账都不判为射门

### Requirement: 进球后中圈开球
系统 SHALL 在进球后由失球方在中圈开球；射门被扑出后由守方门将持球。球的位置变化 MUST 通过动画完成，不得在其他动作进行中瞬移。

#### Scenario: 进球后开球
- **WHEN** 青队进球
- **THEN** 庆祝结束后球回到中圈，由橙队持球，下一个动作从中圈开始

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

