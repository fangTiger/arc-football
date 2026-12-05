# venue-kit Specification

## Purpose
TBD - created by archiving change add-city-map. Update Purpose after archive.
## Requirements
### Requirement: 场所定义与室内生命周期
系统 SHALL 提供 `defineVenue()`，把一个场所的规则、周期、回填、HUD 和按需加载的室内场景组装成符合场景契约的对象。室内场景模块 SHALL 按需加载（单个场所分块 ≤60 KB gzip），进入室内前 MUST NOT 下载。进入时 SHALL 先在城市里飞到建筑前，再推近并交叉淡入室内，约 1.7 秒；返回时倒放。

#### Scenario: 进入与返回
- **WHEN** 用户在地图点击造币厂（状态 `open-soon`），在场所面板点“进入室内 →”，然后按 Esc
- **THEN** 点“进入室内”后约 1.7 秒进入施工中室内，地址栏为 `?place=mint`；按 Esc 后倒放过渡回到地图造币厂取景机位，地址栏为 `?place=map&focus=mint`

### Requirement: 规则 reducer 契约
每个场所的规则 SHALL 是纯函数 `reduce(state, { events, now }) → { state, actions }`：同样的输入总是产生同样的输出，MUST NOT 读写 DOM、网络、随机数或真实时钟。每个 action SHALL 带 `ref`（交易哈希和日志序号）和 `reason`（映射原因的数据）。系统 SHALL 提供 `replay(reducer, fixtures)`，用 `tests/fixtures/city/` 的真实样本回放出 action 序列，供单测对拍。

#### Scenario: 确定性
- **WHEN** 同一份样本用 `replay` 回放两次
- **THEN** 两次的 action 序列逐项相等

#### Scenario: 每个动作可追溯
- **WHEN** reducer 产出任意一个 action
- **THEN** 它的 `ref.tx` 是 66 位十六进制交易哈希，`reason` 非空

### Requirement: 周期与快照
系统 SHALL 提供 `createPeriod({ lengthMs })`，按真实时钟对齐切分周期（例如整点、整 10 分钟），`roll(now)` 在周期结束时返回该周期的快照，最近 6 份保留在内存中。生成快照 MUST NOT 发出任何网络请求。

#### Scenario: 10 分钟班次
- **WHEN** lengthMs 为 600000，时间从 21:49:59 走到 21:50:01
- **THEN** `roll` 返回 21:40–21:50 的快照，当前周期变为 21:50–22:00

### Requirement: 场所报告卡
系统 SHALL 提供 `drawVenueReport()`，生成 1200×675 的报告图片，版式分为标题区（场所名、周期、网络、区块范围）、主视觉区（由场所绘制）、指标区和声明区（页面网址、非官方声明）。下载和分享 SHALL 复用现有战报弹窗。文字超出宽度时 SHALL 按现有 `fitText` 规则截断。

#### Scenario: 空周期
- **WHEN** 一个周期内没有任何事件
- **THEN** 报告卡照常生成，指标显示 0，主视觉区显示“本周期没有记录”

### Requirement: 通用 HUD 组件
系统 SHALL 提供场所记分牌、跑马灯、流水列表和详情卡组件。详情卡固定包含：字段表、映射原因、证据日志、区块浏览器交易链接，以及地址的“查地址”跳转。所有链上来源的文本 MUST 用 `textContent` 写入，MUST NOT 写入 `innerHTML`。组件 SHALL 支持中英双语、手机底部抽屉和 TV 模式隐藏。

#### Scenario: 恶意字符串
- **WHEN** 一条事件的字段包含 `<img src=x onerror=alert(1)>`
- **THEN** 详情卡按纯文本显示该字符串，页面不执行脚本

### Requirement: 进场回填
系统 SHALL 提供 `backfill({ net, address, topics, minutes, maxBytes })`：按 2,000 块分段串行读取 `eth_getLogs`，经令牌桶的回填优先级（低于主轮询）发出，累计响应字节达到 `maxBytes` 时停止并返回 `truncated: true`。同一场所在同一页面内 SHALL 只回填一次。回填 MUST NOT 读取 `0xffff…fffe`。

#### Scenario: 字节上限
- **WHEN** maxBytes 为 60000，第 3 段响应后累计 62000 字节
- **THEN** 不再请求第 4 段，返回已读到的日志和 `truncated: true`

#### Scenario: 只回填一次
- **WHEN** 用户第二次进入同一场所
- **THEN** 不再发出回填请求

### Requirement: 室内场景基础件
系统 SHALL 提供室内场景的基础件：室内调色预设、灯光组合、复用球员骨骼和姿态的人形角色（可换装）、Canvas 招牌纹理、发光精灵。高档室内场景 SHALL 满足 ≤280 draw call、≤30 万三角面。

#### Scenario: 人形角色复用
- **WHEN** 施工中室内创建两名工人
- **THEN** 他们使用与球员相同的骨骼和姿态模块，只是换了服装颜色和头盔

### Requirement: 施工中室内
系统 SHALL 为状态是 `open-soon` 的场所提供一个共用的施工中室内场景，参数是场所 id：围挡、工作灯、两名工人，以及一块施工牌（场所名、将展示的链上数据、预计开放期次）。施工牌文案 MUST 来自场所配置，不得出现写死的示意数字。

#### Scenario: 造币厂施工牌
- **WHEN** 用户进入造币厂
- **THEN** 施工牌显示“造币厂 · 将展示 USDC 铸造与销毁 · 第 3 期开放”

