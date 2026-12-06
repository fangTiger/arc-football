## ADDED Requirements

### Requirement: 体育场返回城市
城市开放且首页为地图时，体育场左上角品牌区 SHALL 显示“← 城市地图”按钮（英文“← City Map”），点击后回到地图。城市关闭或回滚开关 `HOME_PLACE` 为 `'stadium'` 时 MUST NOT 显示这个按钮。

#### Scenario: 从球赛回到城市
- **WHEN** 用户在体育场点击“← 城市地图”
- **THEN** 回到地图总览，地址栏不再带 `place=stadium`

#### Scenario: 回滚时不显示
- **WHEN** `HOME_PLACE` 为 `'stadium'`
- **THEN** 体育场里没有“← 城市地图”按钮
