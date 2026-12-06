## MODIFIED Requirements

### Requirement: 旧链接兼容
系统 SHALL 把没有 `place` 参数、但带有 `addr`、`at`、`view`、`tv`、`capture` 任一参数的链接视为 `place=stadium`，行为与首页切换之前完全一致：首屏、面板、请求和 Esc 行为都不变。`?place=map` 链接 SHALL 继续打开地图。

#### Scenario: 地址深链
- **WHEN** 用户打开 `/?addr=0x…&view=full`
- **THEN** 直接打开体育场里该地址的查询展开视图，与之前一致

#### Scenario: 旧的 TV 链接
- **WHEN** 用户打开 `/?tv`
- **THEN** 进入体育场 TV 模式，与之前一致

#### Scenario: 旧的地图链接
- **WHEN** 用户打开 `/?place=map`
- **THEN** 进入地图

## ADDED Requirements

### Requirement: 首页选择
系统 SHALL 在没有 `place` 参数且没有旧参数时，按以下顺序决定首屏：回滚开关 `HOME_PLACE` 为 `'stadium'` 或城市关闭时进体育场；视口宽度 <768 px 时进体育场；本地偏好 `arc.home` 为 `stadium` 时进体育场；否则进地图。系统 SHALL 在页面隐藏（`pagehide`）时把当前场景写入 `arc.home`（体育场写 `stadium`，其余写 `map`），且 MUST NOT 在本地存储任何链上数据。首页为地图时，体育场的地址 SHALL 写成 `?place=stadium`，地图写成不带 `place` 的地址。地图 SHALL 提供“直接看球”按钮。体育场内没有任何弹层时，Esc SHALL 返回地图。

#### Scenario: 新用户打开首页
- **WHEN** 桌面端新用户打开 `/`
- **THEN** 首屏是地图，体育场在地图上最显眼，并有“直接看球”按钮

#### Scenario: 上次离开时在体育场
- **WHEN** 用户上次在体育场关闭页面，再次打开 `/`
- **THEN** 首屏是体育场

#### Scenario: 窄屏
- **WHEN** 视口宽度为 390 px 的用户打开 `/`
- **THEN** 首屏是体育场

#### Scenario: 回滚
- **WHEN** `HOME_PLACE` 设为 `'stadium'`
- **THEN** `/` 进入体育场，体育场地址不带 `place` 参数，与切换之前一致

#### Scenario: Esc 返回城市
- **WHEN** 用户在体育场内、没有打开任何弹层时按 Esc
- **THEN** 回到地图；有弹层时 Esc 先逐层关闭弹层
