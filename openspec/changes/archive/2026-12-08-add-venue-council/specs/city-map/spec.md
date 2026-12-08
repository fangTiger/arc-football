## ADDED Requirements

### Requirement: 市政区出块议事厅入口
城市地图 SHALL 在市政区显示“出块议事厅”建筑和名牌，点击后进入 `council` 场所；地图上不为它额外发请求。建筑不得与现有建筑和名牌重叠。场所列表与 `?place=council` 直达和其他场所一致。

#### Scenario: 从地图进入
- **WHEN** 在地图上点击出块议事厅名牌
- **THEN** 进入议事厅，URL 为 `?place=council`
