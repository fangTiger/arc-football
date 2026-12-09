## ADDED Requirements
### Requirement: 空闲画面
没有巨鲸时，守夜人 SHALL 在写日志、擦透镜、用望远镜看海之间轮换；航海日志的空状态 SHALL 使用安静提示，并说明只记录 ≥10 万 USDC 的转账。 空闲动作 SHALL 属于背景活动：MUST NOT 可点击，MUST NOT 进入流水或统计，MUST NOT 呈现得像一笔真实交易；出现真实事件时 SHALL 立即恢复正常画面。

#### Scenario: 进入空闲
- **WHEN** 灯塔本班没有巨鲸
- **THEN** 守夜人在几种动作间轮换，航海日志说明记录门槛

#### Scenario: 事件打断空闲
- **WHEN** 处于空闲画面时来了一笔真实事件
- **THEN** 立即恢复正常画面并播放该事件的动作
