## ADDED Requirements

### Requirement: 市集区画廊入口
城市地图 SHALL 在市集区显示“链上画廊”建筑、名牌和读数，点击后进入 `gallery` 场所。建筑不得与现有建筑和名牌重叠。场所列表与 `?place=gallery` 直达和其他场所一致。

#### Scenario: 从地图进入
- **WHEN** 在地图上点击画廊名牌
- **THEN** 进入链上画廊，URL 为 `?place=gallery`
