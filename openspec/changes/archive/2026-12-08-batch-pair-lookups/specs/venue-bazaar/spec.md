## MODIFIED Requirements

### Requirement: 币对与价格
系统 SHALL 按需识别池子的币对：v3 式读 `token0()`、`token1()`；v4 式先向头寸管理合约读 `poolKeys`，查不到时再读 1 次成交收据，从转入和转出池管理器的 Transfer 日志识别两种代币（`0xffff…fffe` 视为原生 USDC）。`token0()`、`token1()`、`poolKeys`、`decimals()` 这类只读调用 SHALL 经 Multicall3（`0xcA11bde05977b3631167028862bE2a173976CA11`）的 `aggregate3` 批量发出：30ms 内的调用合并为一次 `eth_call`，每批最多 40 项，各项独立成功或失败，返回为空视为失败。结果用 LRU 缓存（最多 500 个池子）。命中缓存时 SHALL 随成交提供币对，未命中时 SHALL 先提交成交并显示“池 #前6位 · 识别中”，同时在后台识别币对。识别与位数查询合用每 30 秒最多 8 次批量请求的额度；额度不足时整批延后，不丢项。Multicall3 不可用时，本次会话退回逐项 `eth_call`，额度为每 30 秒 8 次识别和 12 次位数查询。暂时失败（网络、限流）MUST NOT 缓存，可在后续额度内重试。识别完成后 SHALL 更新招牌、流水和已打开的详情卡；识别失败或额度不足时显示“池 #前6位”。招牌价格 SHALL 由 sqrtPriceX96 换算；白名单代币（USDC、EURC、cirBTC、WETH）显示名称和单位，其他代币只显示地址缩写和不带单位的比值，MUST NOT 展示非白名单代币的名称或符号。

#### Scenario: cirBTC/USDC
- **WHEN** 读到池子 `0x82916bee…` 的成交
- **THEN** 招牌显示“cirBTC / USDC”和换算后的价格

#### Scenario: 后台识别币对
- **WHEN** 查询返回的成交未命中币对缓存
- **THEN** 成交立即显示池编号和“识别中”，后续查询按正常间隔运行
- **AND** 币对返回后，招牌、流水和已打开的详情更新，成交数保持原值

#### Scenario: 未知代币
- **WHEN** 一个池子的 token1 不在白名单内
- **THEN** 招牌只显示该代币的地址缩写，不读取也不显示它的名称或符号

#### Scenario: 批量识别
- **WHEN** 30ms 内有 6 个未知 V3 池子需要识别
- **THEN** 只发出 1 次对 Multicall3 的 `eth_call`，包含 12 项 `token0()`/`token1()` 调用

#### Scenario: Multicall3 不可用
- **WHEN** 对 Multicall3 的调用返回 `0x`
- **THEN** 本次会话改为逐项 `eth_call`，识别仍可完成
