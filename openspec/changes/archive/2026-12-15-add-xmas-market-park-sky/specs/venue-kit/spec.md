## ADDED Requirements

### Requirement: 可选节日陈设

场所宿主 SHALL 支持可选的 `seasonDressing` 异步工厂。只有节日开启且场所已进场时 SHALL 请求陈设，向陈设提供当前内景；场所暂停、关闭节日或加载期间失效时 SHALL 停止挂载或释放陈设。

#### Scenario: 节日状态在场所内变更

- **WHEN** 用户在已打开的场所关闭或重新开启节日
- **THEN** 陈设立即移除或重新加载，场所原有链上读取、规则、交互与详情继续运行
