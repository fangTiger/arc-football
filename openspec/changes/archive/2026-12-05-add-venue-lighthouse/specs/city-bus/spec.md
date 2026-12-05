## ADDED Requirements

### Requirement: 事件留存
城市总线 SHALL 在内存中留存页面打开以来最近 60 分钟的复合事件（`whale`、`x402`、`mint`、`burn`、`bridge`、`fx.settle`、`supply.reason`），最多 3,000 条，超出时先丢最旧的；MUST NOT 写入任何持久存储。系统 SHALL 提供 `bus.history({ kinds, sinceMs })`，返回按区块排序的浅拷贝。场所 SHALL 在 mount 时先回放留存事件（不播放动画），再接回填与实时事件，同一 ref 只计一次。

#### Scenario: 晚进场也有数据
- **WHEN** 页面打开 20 分钟内出现 30 次巨鲸，用户此后第一次进入灯塔
- **THEN** 航海日志里有这 30 条记录，且没有播放补光动画

#### Scenario: 上限
- **WHEN** 留存超过 3,000 条
- **THEN** 丢弃最旧的事件，`bus.history().length` 为 3000

#### Scenario: 不持久化
- **WHEN** 用户刷新页面
- **THEN** `bus.history()` 为空，localStorage、IndexedDB 中没有留存事件
