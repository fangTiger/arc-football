## MODIFIED Requirements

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
