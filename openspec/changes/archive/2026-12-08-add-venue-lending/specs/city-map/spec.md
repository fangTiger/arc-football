## ADDED Requirements

### Requirement: 金融区借贷行入口
城市地图 SHALL 在金融区显示“借贷行”建筑、名牌和读数，点击后进入 `lending` 场所。建筑不得与现有建筑和名牌重叠，地图读数只使用本页会话上次离场保存的值。加入后地图总览 MUST 仍满足高档 ≤280 次绘制、低档 ≤150 次绘制与 ≤15 万三角面。场所列表与 `?place=lending` 直达和其他场所一致。

#### Scenario: 从地图进入
- **WHEN** 在地图上点击借贷行名牌
- **THEN** 进入借贷行，URL 为 `?place=lending`
