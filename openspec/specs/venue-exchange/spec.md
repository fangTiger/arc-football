# venue-exchange Specification

## Purpose
TBD - created by archiving change add-venue-exchange. Update Purpose after archive.
## Requirements
### Requirement: 行情数据
交易所 SHALL 读取 V4 `Swap`、V3 `Swap` 和 V4 `Initialize`，查询过滤条件 MUST NOT 包含 `USDC_NATIVE_LOG`。交易对复用夜市的交易池缓存和批量识别额度（每 30 秒 8 次批量请求）。回填入账后，未知池（按出现笔数降序）和已识别交易对里位数未知的代币（按成交额降序）SHALL 一次性提交批量识别，额度内分批完成。识别成功后用该池已累计的回填成交更新行情。价格由 `sqrtPriceX96` 换算：含 USDC 的交易对以 USDC 计价，含 EURC 且不含 USDC 的以 EURC 计价，已识别且两边都不是 USDC/EURC 的成交只计入“其他”的笔数。未知池单列为“识别中”，流水显示池编号缩写。成交额取计价币一侧的绝对值，换算只用计价币位数。实时轮询 12 秒；进场回填最近 5 分钟，≤150 KB、≤6 次请求，回填事件只更新状态、不演动作。

#### Scenario: USDC 计价
- **WHEN** 读到一笔 cirBTC/USDC 池的成交
- **THEN** 行情格显示“1 cirBTC = x USDC”的最新价，成交额按 USDC 一侧累计

#### Scenario: 无法计价
- **WHEN** 读到一笔交易对已识别且两边都不是 USDC 或 EURC 的成交
- **THEN** 这笔只计入“其他”笔数，不占行情格

#### Scenario: 进场快速填满
- **WHEN** 回填里出现 30 个未知池子
- **THEN** 这些池子在不超过 2 次批量请求内完成识别，行情格随之更新

### Requirement: 代币显示
交易所 SHALL 只对已登记代币（USDC、EURC、cirBTC、WETH、USYC）显示代号；其他代币 MUST 显示为“代币 0x1234…abcd”，MUST NOT 读取或显示链上的 symbol 和 name。未登记代币仅在换算价格时读取一次 `decimals()` 并缓存，经 Multicall3 批量发出，与池键识别共用批量额度，按该代币所属交易对的成交额降序处理。所有链上内容 MUST 用 textContent 或 Canvas 文本写入，不得写入 innerHTML。

#### Scenario: 新代币
- **WHEN** 一个未登记代币与 USDC 的交易池发生成交
- **THEN** 行情格写“代币 0x1234…abcd / USDC”，价格未知时显示“价格识别中”（英文 “Pricing…”），涨跌幅和走势线留空。取得位数后补上价格

### Requirement: 交易大厅场景
交易所 SHALL 显示弧形行情大屏（3×4 共 12 格，按本时段计价币一侧成交额取前 12 个已识别并以 USDC/EURC 计价的交易对，价格可用后显示最新价、涨跌幅和迷你走势线）、环绕大厅的滚动报价带、二层开市钟台、成交额计数器、4 排交易席位和交易员，以及玻璃幕墙外的城市夜景。报价带只纳入已识别交易对。涨跌幅以本次进场该交易对的第一笔有价格的成交为基准，上涨用 ▲ 和青色，下跌用 ▼ 和橙色。只使用首包已有的 THREE 几何类。高档 ≤220 次绘制、≤20 万三角面。`__debug.venue('exchange')` SHALL 报告格数、报价带长度、新上市数、大宗队列、钟状态和渲染统计。开启声音时，交易大厅 SHALL 播放轻微的人群低语、零星键盘声和通风底噪，实时成交以买卖不同音高的短音提示（每秒最多两次），大宗横幅出现时播放双音，回填成交静音。

#### Scenario: 实时成交
- **WHEN** 读到一笔已识别且价格可用的实时成交
- **THEN** 对应行情格刷新价格并闪一下边框，报价带队首插入这笔，附近一名交易员抬手

#### Scenario: 不用真实品牌
- **WHEN** 进入交易所
- **THEN** 画面上没有任何真实交易所的名称、标识或 logo

### Requirement: 新上市敲钟
读到实时 V4 `Initialize` 时，交易所 SHALL 让开市钟摆动约 1.5 秒并播放钟声（受全局静音控制），“新上市”栏顶部加一行，写交易对和时间，最多保留 6 行。回填读到的只进栏，不敲钟。

#### Scenario: 新交易池上线
- **WHEN** 读到一条实时 `Initialize`
- **THEN** 钟摆动并响一次，新上市栏顶部出现该交易对

### Requirement: 大宗成交
单笔成交额 ≥10,000 USDC 时，交易所 SHALL 在大屏中部显示“大宗成交”横幅 3 秒，写交易对、方向和金额。同一时刻只显示一条，最多排队 3 条，超出的丢弃。

#### Scenario: 连续大宗
- **WHEN** 1 秒内读到 5 笔 ≥10,000 USDC 的成交
- **THEN** 依次显示前 4 笔（1 条在显示、3 条排队），第 5 笔不显示，但仍计入行情和成交额

### Requirement: 代币化资产栏
交易所 SHALL 在大屏一角列出 USYC、cirBTC、WETH、EURC 的链上流通量，每 5 分钟读一次 `totalSupply()`。流通量为 0 时显示“已上线 · 暂无流通”。

#### Scenario: USYC 暂无流通
- **WHEN** USYC 的 `totalSupply()` 返回 0
- **THEN** 资产栏 USYC 一行显示“已上线 · 暂无流通”

### Requirement: 交易所 HUD 与时段报告
HUD SHALL 提供：
- 记分牌：成交笔数、成交额、活跃交易对、新上市、“其他”、“识别中 n 笔”、时段剩余；
- “行情”分页：可按成交额或涨跌幅排序；
- “新上市”分页；
- 流水；
- 详情卡：交易对、版本、方向、价格、金额、地址、交易链接；
- 中性说明文字，写明“不构成任何投资建议”。

时段报告 SHALL 给出成交额最高、涨幅最大、跌幅最大的交易对和新上市数量。

#### Scenario: 时段结束
- **WHEN** 一个时段结束
- **THEN** 报告卡列出成交额最高、涨幅最大、跌幅最大的交易对和新上市数量

