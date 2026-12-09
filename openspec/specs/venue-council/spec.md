# venue-council Specification

## Purpose
TBD - created by archiving change add-venue-council. Update Purpose after archive.
## Requirements
### Requirement: 区块头数据
议事厅 SHALL 只在进场后读取区块头：每 2 秒读最新区块头（`eth_getBlockByNumber(latest, false)`），进场补读最近 40 个区块头（≤80 KB）。两次读取之间跳过的区块 MUST NOT 补读，只计入“未观察到的区块”。离场后 MUST 停止所有请求。

#### Scenario: 跳块
- **WHEN** 相邻两次读到的区块号相差 4
- **THEN** 观察区块数加 1，未观察数加 3，不发额外请求

### Requirement: 提议者只显示地址
席位和流水 SHALL 使用提议者地址缩写。详情卡 SHALL 显示完整提议者地址并提供复制和场所内查地址。提议者 MUST NOT 配机构名、标志或品牌。HUD SHALL 说明：“Arc 主网由许可制验证者出块；本页只显示链上的提议者地址。”

#### Scenario: 席位标签
- **WHEN** 查看任一席位
- **THEN** 标签只有地址缩写和出块次数

### Requirement: 议事厅场景
议事厅 SHALL 为每个出现过的提议者设一个席位，最多 24 席，按首次出现顺序排列。每个新区块 SHALL 把议事槌传到该提议者席位并点亮席位，中央大屏显示区块号、交易数和出块间隔，席位上方的光柱高度随区块交易数变化。只使用首包已有的 THREE 几何类；高档 ≤220 次绘制、≤20 万三角面。`__debug.venue('council')` SHALL 报告席位数、观察与未观察区块数和渲染统计。

#### Scenario: 新区块
- **WHEN** 读到一个新的区块头
- **THEN** 议事槌移到该区块提议者的席位，中央大屏更新区块号

### Requirement: 议事厅 HUD 与报告
HUD SHALL 提供记分牌（观察区块数、提议者数、平均出块间隔、最长连续出块、时段剩余）、席位表（各地址出块次数与占比）、流水和详情卡（提议者地址、区块号、时间、交易数、Gas 用量、浏览器链接）。时段报告 SHALL 给出观察区块数、提议者数、出块最多和最少的提议者、平均出块间隔。

#### Scenario: 时段报告
- **WHEN** 一个时段结束
- **THEN** 报告卡列出出块最多和最少的提议者地址缩写

