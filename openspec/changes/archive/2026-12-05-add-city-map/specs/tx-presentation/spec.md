## MODIFIED Requirements

### Requirement: 弹出层关闭顺序
系统 SHALL 用 Esc 一次只关闭最上层的弹出物，顺序为：战报弹窗、转账详情卡、查地址展开视图（收起为侧栏）、查地址面板。本次会话是从城市地图进入体育场时，以上都已关闭后再按 Esc SHALL 返回城市地图；直接打开体育场（包括 `/` 和所有旧链接）时，Esc 不返回城市。

#### Scenario: 战报弹窗和查地址面板同时打开
- **WHEN** 两者都打开时用户按 Esc
- **THEN** 只有战报弹窗关闭；再按一次 Esc 才关闭查地址面板

#### Scenario: 展开视图与详情卡
- **WHEN** 查地址展开视图中打开了详情卡，用户按 Esc
- **THEN** 只关闭详情卡，展开视图保持

#### Scenario: 从城市进入后返回
- **WHEN** 用户从地图进入体育场，没有任何弹出物时按 Esc
- **THEN** 倒放进场过渡，回到城市地图

#### Scenario: 直接打开首页时 Esc
- **WHEN** 用户直接打开 `/`，没有任何弹出物时按 Esc
- **THEN** 画面停留在体育场，不离开

## ADDED Requirements

### Requirement: 城市入口
`CITY_ENABLED` 为 true 时，系统 SHALL 在体育场品牌区显示“Arc 不夜城 →”入口（中英双语）。点击后倒放进场过渡，回到城市地图总览。TV 模式和 `?capture` 下隐藏入口。

#### Scenario: 从体育场进城
- **WHEN** 用户在体育场点击“Arc 不夜城 →”
- **THEN** 地址栏变为 `?place=map`，画面过渡到城市地图，比赛在后台继续
