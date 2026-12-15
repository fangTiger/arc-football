# season-xmas Specification

## Purpose
TBD - created by archiving change add-xmas-season-core. Update Purpose after archive.
## Requirements
### Requirement: 节日历和即时开关

系统 SHALL 从降临第一主日本地零时到次年 1 月 7 日零时默认启用节日，按本地历日推进阶段。系统 SHALL 提供 `season:state` 和当前状态读取接口。品牌卡 SHALL 提供双语开关，关闭偏好仅保存到当前标签页的 `sessionStorage`。

#### Scenario: 强制日期与关闭

- **WHEN** 打开 `?season-date=2026-12-24T18:00:00` 并在城市品牌卡关闭节日
- **THEN** 阶段为平安夜，节日状态立即变为关闭，雪恢复常规天气，树从地图移除
- **AND** 独立新标签页默认启用，`?xmas=0` 强制关闭，`?xmas=1` 允许季外开启

#### Scenario: 节日资源加载

- **WHEN** 加载启用节日的城市
- **THEN** 加载页允许以低优先级预取，节日模块在城市首帧之后导入
- **AND** 季外或强制关闭时跳过节日资源下载

### Requirement: 账本圣诞树

系统 SHALL 在中央公园挂载圣诞树，按真实 USDC 转账逐盏点灯并广播 `season:tree`，以事件类型区分挂饰。每盏实时灯 SHALL 保持三分钟新鲜状态，树顶星 SHALL 代表近一小时快照和本页观测中的最大一笔真实 USDC 转账。

#### Scenario: 读取树的统计

- **WHEN** 悬停、聚焦或点击圣诞树地图标签
- **THEN** 显示本页今日点灯数和近一小时已观测最大转账金额，说明数据口径
- **AND** 快照与复合事件不重复点亮实时灯

### Requirement: 开场点灯

系统 SHALL 在全季首次访问播放互动完整版，同日再访播放三秒短版，并允许用任意按键或点击跳过，点灯开关自身可启动倒数。记录 SHALL 带版本并在季末三十日后清理。TV、录制、减少动态效果和节日关闭时系统 SHALL 跳过仪式。

#### Scenario: 实时链上倒数

- **WHEN** 用户点击点灯，且 Arc 正常推进区块
- **THEN** 以确认的新区块逐格显示十到一，随后点亮圣诞树
- **AND** 总线依次发出 armed、tick、lit、done，跳过时发出 skip

#### Scenario: 连接暂不可用

- **WHEN** 链连接失败或链头停止推进
- **THEN** 界面标注改以整秒计数，并省略没有真实新区块的块高

