## ADDED Requirements
### Requirement: 空闲画面
借贷行超过 10 分钟没有操作时，柜员 SHALL 整理单据、盖章，水箱水面 SHALL 保持缓慢波动。 空闲动作 SHALL 属于背景活动：MUST NOT 可点击，MUST NOT 进入流水或统计，MUST NOT 呈现得像一笔真实交易；出现真实事件时 SHALL 立即恢复正常画面。

#### Scenario: 进入空闲
- **WHEN** 借贷行 11 分钟没有操作
- **THEN** 柜员在整理单据，水箱水面缓慢波动

#### Scenario: 事件打断空闲
- **WHEN** 处于空闲画面时来了一笔真实事件
- **THEN** 立即恢复正常画面并播放该事件的动作
