## ADDED Requirements

### Requirement: 市政区代理人事务所入口
城市地图 SHALL 在市政区显示“代理人事务所”建筑、名牌和读数，点击后进入 `agents` 场所。建筑不得与现有建筑和名牌重叠。场所列表与 `?place=agents` 直达和其他场所一致。

#### Scenario: 从地图进入
- **WHEN** 在地图上点击代理人事务所名牌
- **THEN** 进入代理人事务所，URL 为 `?place=agents`
