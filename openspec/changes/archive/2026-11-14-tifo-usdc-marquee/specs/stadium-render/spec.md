## MODIFIED Requirements
### Requirement: 看台拼图
系统 SHALL 在远端看台和两端球门后看台显示卡片马赛克风格的拼图。远端拼图为蓝底循环长条，包含"USDC"字样、通用硬币图标、ARC 与 LIVE 字样；页面开场以翻卡波浪举起后 SHALL 常驻不放下，并 SHALL 以"一张卡一格"的步进持续从右向左滚动，卡片格子本身不移动。两端拼图为两队队色条纹，SHALL 在页面开场、进球后、新一场开球时举起，平时约每 150 秒举起一次，每次约 20 秒，举起和放下都有翻卡波浪动画。项目默认 MUST NOT 在拼图中使用任何真实球队的队徽或名称。

#### Scenario: 开场
- **WHEN** 页面加载完成
- **THEN** 3 秒内远端拼图开始举起，`__debug.state().tifo.raised` 为 true

#### Scenario: 远端常驻滚动
- **WHEN** 页面运行超过 30 秒
- **THEN** `__debug.state().tifo.reveal` 保持不低于 1，`tifo.scroll` 随时间增大

#### Scenario: 进球
- **WHEN** 任一队进球
- **THEN** 两端拼图举起约 15 秒后放下，远端拼图保持举起
