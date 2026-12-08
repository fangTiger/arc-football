## ADDED Requirements

### Requirement: 港口区流动性码头入口
城市地图 SHALL 在港口区集装箱堆场中央显示“流动性码头”名牌和读数，点击后进入 `dock` 场所。堆场原有集装箱布景保留。场所列表与 `?place=dock` 直达和其他场所一致。

#### Scenario: 从地图进入
- **WHEN** 在地图上点击码头名牌
- **THEN** 进入流动性码头，URL 为 `?place=dock`
