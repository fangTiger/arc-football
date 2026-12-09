# venue-workshop Specification

## Purpose
TBD - created by archiving change add-venue-workshop. Update Purpose after archive.
## Requirements
### Requirement: 工坊数据
开发者工坊 SHALL 只在进场后读取链上日志，过滤条件只按 topic、不限地址，读取四类事件：合约初始化（`Initialized(uint8)` 与 `Initialized(uint64)`）、代理升级（`Upgraded(address)`）、所有权设立（`OwnershipTransferred` 且原所有者为零地址）、所有权移交（原所有者非零地址）。过滤条件 MUST NOT 包含 `0xffff…fffe`。进场 SHALL 先回填最近约 60 分钟并立即显示，再在后台往回补读到浏览器本地时间当天 0 点；当天回填单页不超过 9,000 块，总计不超过 20 个请求、400 KB，所有请求串行并经过全局令牌桶。之后每 15 秒实时轮询。离场 MUST 停止所有请求。同一笔交易中初始化的多个合约 SHALL 合并为一次上线。

#### Scenario: 进场先出画面
- **WHEN** 用户在 22:00 进入工坊
- **THEN** 最近约 1 小时的事件先显示，随后每段后台补读提交时显示“正在补读，已回溯到 HH:MM”，补读完成后显示“已回溯到 00:00”

#### Scenario: 一次上线多个合约
- **WHEN** 一笔交易里有 3 条 `Initialized` 日志，来自 3 个不同地址
- **THEN** 流水中记一次上线，标注 3 个合约

#### Scenario: 离场停止
- **WHEN** 补读进行中用户返回城市
- **THEN** 补读和实时轮询都停止，不再发出请求

### Requirement: 工坊场景
工坊 SHALL 有装配台、上线架、零件架、工具墙和行车吊。每次上线 SHALL 在装配台组装一台机器并推上上线架；代理升级 SHALL 由技师给已有机器换零件；所有权设立或移交 SHALL 表现为递交钥匙。同一工位同一时刻只演一件，队列超过 6 件时只更新数字。工位上 SHALL 始终有背景工程师在工作；背景活动 MUST NOT 可点击，MUST NOT 进入流水或统计。超过 10 分钟没有事件时 SHALL 进入安静时画面，记分牌显示距上一次上线的时间。

#### Scenario: 新合约上线
- **WHEN** 实时读到一次上线
- **THEN** 装配台组装一台机器并推上上线架，流水新增一行

#### Scenario: 冷清时段
- **WHEN** 工坊 12 分钟没有事件
- **THEN** 工程师在调试机器，记分牌显示“距上一次上线 12 分钟”

### Requirement: 工坊 HUD 与报告
HUD SHALL 提供记分牌（今日上线交易笔数、今日新合约个数、代理升级、所有权设立与移交、最近一小时上线数）、流水、详情卡（合约地址、交易链接、事件类型、区块时间）和回溯进度。补读时流水空态 SHALL 显示“已覆盖区间暂无记录”，确认本时段覆盖完整后才可显示“本时段没有记录”。详情卡打开时 SHALL 向 Sourcify 查询一次该合约的验证名称，查到时显示名称，查不到显示“未验证”；同一合约只查一次。界面 SHALL 说明“只展示链上事件，不代表合约安全或可信”。链上与第三方内容 MUST 用 textContent 或 Canvas 写入。中英文案齐全。

#### Scenario: 打开详情卡
- **WHEN** 用户点开一次上线
- **THEN** 详情卡显示合约地址与交易链接，并在查到验证名称后补上名称，否则显示“未验证”

