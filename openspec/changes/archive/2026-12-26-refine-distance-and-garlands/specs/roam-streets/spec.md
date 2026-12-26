## ADDED Requirements
### Requirement: 远处楼墙层次
漫游时，远处楼体的墙面 SHALL 显示熄灯的窗洞；住宅 SHALL 带窗台与壁柱，写字楼 SHALL 带楼板与立柱。墙面 MUST NOT 只剩亮窗和单一底色。细节小于像素时 MUST 收敛为平均值，不得闪烁。

#### Scenario: 沿街远望
- **WHEN** 座驾在路面上，视野里有两百米以外的楼
- **THEN** 楼面能分辨亮窗、暗窗和墙体
