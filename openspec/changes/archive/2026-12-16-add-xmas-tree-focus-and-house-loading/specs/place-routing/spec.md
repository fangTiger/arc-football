## ADDED Requirements

### Requirement: 季节地标聚焦路由

地图 SHALL 在圣诞季开启时解析 `focus=xmas-house` 并打开圣诞树近景；节日关闭时忽略此聚焦参数。

#### Scenario: 节日深链和返回

- **WHEN** 在节日开放时打开聚焦深链、点击季节地标或经历史恢复聚焦
- **THEN** 地图显示季节近景和面板，退出聚焦与常设场所使用相同的返回行为

#### Scenario: 非节日期间访问近景

- **WHEN** 节日关闭时打开圣诞树聚焦深链
- **THEN** 地图保持总览
