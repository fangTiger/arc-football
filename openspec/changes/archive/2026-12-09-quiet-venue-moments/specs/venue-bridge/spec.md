## ADDED Requirements
### Requirement: 空闲画面
跨链桥超过 5 分钟没有车次时，收费亭显示屏 SHALL 写“距上一车 X 分钟”，收费员 SHALL 做空闲动作。 空闲动作 SHALL 属于背景活动：MUST NOT 可点击，MUST NOT 进入流水或统计，MUST NOT 呈现得像一笔真实交易；出现真实事件时 SHALL 立即恢复正常画面。

#### Scenario: 进入空闲
- **WHEN** 跨链桥 6 分钟没有车次
- **THEN** 收费亭显示“距上一车 6 分钟”，收费员在做空闲动作

#### Scenario: 事件打断空闲
- **WHEN** 处于空闲画面时来了一笔真实事件
- **THEN** 立即恢复正常画面并播放该事件的动作
