# venue-agents Specification

## Purpose
TBD - created by archiving change add-venue-agents. Update Purpose after archive.
## Requirements
### Requirement: 代理身份数据
代理人事务所 SHALL 读取 ERC-8004 IdentityRegistry、ReputationRegistry、ValidationRegistry 的事件，在本地按 topic0 分为登记、资料变更、评价、验证四类；ERC-721 Transfer 与 Approval MUST 不单独计数。界面只显示代理编号、所有者地址缩写和事件类型，MUST NOT 读取或显示 tokenURI、元数据键值等字符串内容。实时轮询 15 秒；进场回填最近 30 分钟，≤80 KB、≤4 次请求，回填只更新状态。

#### Scenario: 登记不重复计数
- **WHEN** 同一笔交易里有 `Registered` 和铸造 `Transfer`
- **THEN** 登记数只加 1

### Requirement: 批量登记提示
同一所有者在 60 秒内登记 ≥5 个代理时，这些登记 SHALL 标记为疑似批量登记：档案墙上用灰色显示，记分牌显示“疑似批量登记 n”。HUD SHALL 常驻说明：“登记只说明链上发生了这件事，不代表这个代理真实在运营。”

#### Scenario: 批量登记
- **WHEN** 同一所有者在 30 秒内登记了 6 个代理
- **THEN** 这 6 个抽屉为灰色，记分牌的疑似批量登记数加 6

### Requirement: 办事大厅场景
代理人事务所 SHALL 显示取号机、叫号屏、登记 / 资料变更 / 评价三个窗口、8×12 档案墙、一名办事员，以及排队的代理机器人（同一时刻最多 8 个）。实时登记 SHALL 点亮一格档案墙抽屉，叫号屏显示该代理编号；评价事件 SHALL 让评价窗口上方的星级灯闪一下。只使用首包已有的 THREE 几何类；高档 ≤220 次绘制、≤20 万三角面。`__debug.venue('agents')` SHALL 报告各类计数、队列和渲染统计。

#### Scenario: 新代理登记
- **WHEN** 读到一条实时 `Registered`
- **THEN** 一个机器人走到登记窗口，档案墙新点亮一格，叫号屏显示其编号

### Requirement: 事务所 HUD 与报告
HUD SHALL 提供记分牌（登记、资料变更、评价、疑似批量登记、时段剩余）、流水和详情卡（事件类型、代理编号、所有者地址、交易链接）。时段报告 SHALL 给出登记数、资料变更数、评价数和批量登记占比。

#### Scenario: 时段结束
- **WHEN** 一个时段结束
- **THEN** 报告卡列出四项统计

