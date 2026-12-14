## ADDED Requirements

### Requirement: 宣传录制的电影机位

桌面城市漫游在当前页面启用 `capture=1` 时 SHALL 通过 `window.__debug.promoCamera` 提供低机位追车 `low`、侧面跟拍 `side`、空中环绕 `orbit`、俯冲前置 `front` 和恢复原镜头 `default`。系统 SHALL 将预设应用到相机取景，保持现有驾驶、飞行、翻滚、碰撞和链上演出规则。录制工具 SHALL 可通过 `window.__debug.promoRoam` 读取实际漫游状态。普通访问 SHALL 沿用现有漫游镜头。

#### Scenario: 在录制中切换机位

- **WHEN** 带 `capture=1` 的桌面访问进入漫游并请求有效机位
- **THEN** 相机使用平滑过渡进入该机位，驾驶输入与路况继续生效
- **AND** 无效机位返回失败并保留当前预设

#### Scenario: 在空中翻滚或俯冲

- **WHEN** 录制选用空中环绕或前置机位，车辆起飞后通过正常操控翻滚或俯冲
- **THEN** 相机从对应视角拍摄车辆的实际动作，保留飞行相机避障
- **AND** 空中机位在车辆起飞前沿用原镜头

#### Scenario: 访问隔离与退出

- **WHEN** 普通访问进入漫游，或录制访问退出当前漫游
- **THEN** 当前访问没有可用的电影机位调试接口
- **AND** 下次进入漫游时从原镜头开始，机位不会保存至本地存储
