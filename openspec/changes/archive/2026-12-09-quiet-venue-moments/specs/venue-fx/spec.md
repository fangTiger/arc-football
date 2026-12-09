## ADDED Requirements
### Requirement: 空闲画面
汇兑所超过 10 分钟没有成交时，席位交易员 SHALL 做空闲动作（看报、喝茶、整理单据），排队客人 SHALL 逐步减少到 1–2 人。 空闲动作 SHALL 属于背景活动：MUST NOT 可点击，MUST NOT 进入流水或统计，MUST NOT 呈现得像一笔真实交易；出现真实事件时 SHALL 立即恢复正常画面。

#### Scenario: 进入空闲
- **WHEN** 汇兑所 12 分钟没有成交
- **THEN** 交易员在做空闲动作，排队客人不超过 2 人

#### Scenario: 事件打断空闲
- **WHEN** 处于空闲画面时来了一笔真实事件
- **THEN** 立即恢复正常画面并播放该事件的动作
