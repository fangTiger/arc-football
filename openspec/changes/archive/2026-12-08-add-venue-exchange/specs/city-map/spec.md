## ADDED Requirements

### Requirement: 金融区交易所入口
城市地图 SHALL 在金融区显示“交易所”大楼、名牌和读数，点击后进入 `exchange` 场所。大楼不得与金融区现有建筑重叠，裙楼有一圈行情跑马灯。场所列表与 `?place=exchange` 直达和其他场所一致。

#### Scenario: 从地图进入
- **WHEN** 在地图上点击交易所名牌
- **THEN** 进入交易所大厅，URL 为 `?place=exchange`
