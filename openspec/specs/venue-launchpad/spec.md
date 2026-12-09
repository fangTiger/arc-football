# venue-launchpad Specification

## Purpose
TBD - created by archiving change add-venue-launchpad. Update Purpose after archive.
## Requirements
### Requirement: 发射台数据
meme 发射台 SHALL 只在进场后读取链上数据。发射 SHALL 由 `Transfer` 日志中原持有人为零地址、接收方为发射合约 `0x934412cf3a409f009e8c4cc546a4bc03c300e51f` 的记录识别，过滤只按 topic、不限代币地址，MUST NOT 包含 `0xffff…fffe`。进场 SHALL 先回填最近约 60 分钟并立即显示，再在后台补到浏览器本地当天 0 点（不超过 20 个请求、200 KB）。系统 SHALL 对出现过的代币批量读取 `name()`、`symbol()`、`decimals()` 并缓存，显示前去掉控制字符，名称超过 24 个字符时截断。对当天发射的代币，系统 SHALL 按代币地址读取 `Transfer`：先回填最近 60 分钟（不超过 300 KB），之后每 15 秒实时轮询，并统计每个代币最近一小时的转手次数。转手回填因预算用尽而读不满一小时时，流水 SHALL 提示“近一小时转手只统计到 HH:MM 起”，给出实际统计起点。离场 MUST 停止所有请求。

#### Scenario: 识别一次发射
- **WHEN** 读到代币 `0x72d0…7777` 从零地址转给发射合约的 `Transfer`
- **THEN** 记一次发射，名称取该代币 `name()` 的返回值

#### Scenario: 名称含控制字符
- **WHEN** 代币名称包含换行或零宽字符
- **THEN** 显示时去掉这些字符

#### Scenario: 离场停止
- **WHEN** 补读进行中用户返回城市
- **THEN** 所有读取停止，不再发出请求

### Requirement: 发射台场景
发射台 SHALL 有发射台、火箭架、“今日发射榜”、控制台和观众区。每个新币 SHALL 是一枚带名称牌的火箭：上线时点火升空；最近一小时仍有转手的火箭在榜上发光悬停，没有转手的逐渐熄灭落回架上。背景技师与观众 MUST NOT 可点击，MUST NOT 进入流水或统计。超过 10 分钟没有新币时 SHALL 进入安静时画面，记分牌显示距上一次发射的时间。

#### Scenario: 新币发射
- **WHEN** 实时读到一次发射
- **THEN** 一枚带该币名称牌的火箭点火升空，流水新增一行

#### Scenario: 冷掉的币
- **WHEN** 某个当天发射的币最近一小时没有转手
- **THEN** 它的火箭熄灭并落回架上

### Requirement: 发射台 HUD 与说明
HUD SHALL 提供记分牌（今日发射数、最近一小时发射、最活跃新币、仍在交易的新币占比、距上一次发射）、流水、“今日榜”分页和详情卡（名称、符号、代币地址、上线时间、交易链接、发币人、最近一小时转手次数）。发币人 SHALL 在详情卡打开时读取一次上线交易的发送方。界面 SHALL 显示说明：“代币名称和符号由发币人自行设置，与任何真实公司、品牌或个人无关；只展示链上数据，不构成任何投资建议。” 界面 MUST NOT 提供买卖入口、价格预测或竞猜。代币名称等链上内容 MUST 用 textContent 或 Canvas 写入。中英文案齐全。

#### Scenario: 查看一枚火箭
- **WHEN** 用户点击榜上一枚火箭
- **THEN** 右侧出现该币的详情卡，并显示名称说明

