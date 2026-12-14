## MODIFIED Requirements

### Requirement: 旧链接兼容
系统 SHALL 把没有 `place` 参数、但带有 `addr`、`at`、`view`、`tv` 或旧截图参数 `capture` 的链接视为 `place=stadium`，延续原有的首屏、面板、请求和 Esc 行为。精确的 `capture=1` SHALL 只启用录制模式，场所继续按普通链接的规则确定。显式的 `?place=map` 链接 SHALL 继续打开地图。

#### Scenario: 地址深链
- **WHEN** 用户打开 `/?addr=0x…&view=full`
- **THEN** 直接打开体育场里该地址的查询展开视图

#### Scenario: 旧的 TV 链接
- **WHEN** 用户打开 `/?tv`
- **THEN** 进入体育场 TV 模式

#### Scenario: 旧的地图链接
- **WHEN** 用户打开 `/?place=map`
- **THEN** 进入地图

#### Scenario: 录制模式使用普通首页
- **WHEN** 使用桌面默认首页的用户打开 `/?capture=1`
- **THEN** 进入地图并启用录制模式

#### Scenario: 旧截图链接
- **WHEN** 用户打开 `/?capture`
- **THEN** 进入体育场并使用旧截图行为
