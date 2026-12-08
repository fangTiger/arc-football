## ADDED Requirements

### Requirement: 市政区报刊亭入口
城市地图 SHALL 在市政区显示“报刊亭”名牌和读数（最新一条新闻的时间），点击后进入 `newsstand` 场所。报亭不得与市政区现有建筑重叠。场所列表与 `?place=newsstand` 直达和其他场所一致。

#### Scenario: 从地图进入
- **WHEN** 在地图上点击报刊亭名牌
- **THEN** 进入报刊亭，URL 为 `?place=newsstand`
