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

### Requirement: 代理人事务所室内细节第二轮
代理人事务所室内 SHALL 以邮局为精细度标杆补齐陈设：候客区座椅与绿植、天花灯带与吊灯、档案墙格口细节、地毯与导向地标、墙面挂画与时钟、窗外市政区夜景。陈设 MUST 是程序化几何体或 Canvas 纹理，MUST NOT 出现真实品牌。背景陈设和背景角色 MUST NOT 可点击、MUST NOT 进入流水或统计。

#### Scenario: 默认机位可读
- **WHEN** 桌面 1440×900 高档进入代理人事务所，面板展开
- **THEN** 新增陈设在默认机位可见，标牌文字完整可读，主体不被面板遮挡，人物不穿模

#### Scenario: 背景陈设不可点击
- **WHEN** 用户点击新增的背景陈设
- **THEN** 不打开详情卡，流水和记分牌没有变化

### Requirement: 事务所详情卡地址
事务所每类事件的详情卡 SHALL 显示“操作地址”（交易发起人，打开详情卡时按需读取并缓存），以及日志中可得的角色地址（登记的代理所有者、评价人、验证方）和所属注册表合约地址。地址 MUST 以完整形式显示，并提供复制与场所内查地址；交易哈希 MUST 可点击跳转区块浏览器。流水列表 MUST NOT 增加地址。

#### Scenario: 资料变更有地址
- **WHEN** 用户点开一条“资料变更”记录
- **THEN** 详情卡先显示“查询中…”，随后显示交易发起人的完整地址，带复制和查地址；注册表合约地址同样可查

#### Scenario: 登记显示所有者
- **WHEN** 用户点开一条“登记”记录
- **THEN** 详情卡显示完整的代理所有者地址和操作地址，均可复制和查地址

