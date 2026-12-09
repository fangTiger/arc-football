## ADDED Requirements
### Requirement: 空闲画面
售货机巷超过 2 分钟没有售出时，各机器屏幕 SHALL 进入待机画面（价签轮播、灯光呼吸）。 空闲动作 SHALL 属于背景活动：MUST NOT 可点击，MUST NOT 进入流水或统计，MUST NOT 呈现得像一笔真实交易；出现真实事件时 SHALL 立即恢复正常画面。

#### Scenario: 进入空闲
- **WHEN** 售货机巷 3 分钟没有售出
- **THEN** 各机器屏幕显示待机画面

#### Scenario: 事件打断空闲
- **WHEN** 处于空闲画面时来了一笔真实事件
- **THEN** 立即恢复正常画面并播放该事件的动作
