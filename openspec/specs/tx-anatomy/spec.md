# tx-anatomy Specification

## Purpose
把一笔交易收据里的全部日志解成步骤，说明它在城里经过了哪些场所；球场与场所详情卡的“整笔交易”区块。
## Requirements
### Requirement: 收据解码
系统 SHALL 提供 `decodeReceipt(receipt, net)`，按 logIndex 顺序把收据日志解成步骤。每一步包含 kind、文案参数、金额（按代币小数位换算）、相关地址和所属场所 id（可为空）。已知代币的 Transfer SHALL 区分铸造、销毁和转账。原生 USDC 日志 MUST 跳过。无法识别的事件 SHALL 按合约地址归并计数，MUST NOT 猜测含义。最多列出 40 步，其余计入“另有 N 个事件”。解码 MUST 是纯函数，不发请求。

#### Scenario: 跨链入城后兑换
- **WHEN** 一笔收据依次包含 CCTP MessageReceived、MintAndWithdraw、USDC 铸造 Transfer、FxEscrow TradeRecorded
- **THEN** 步骤依次为“跨链入城”“铸造 USDC”“汇兑所成交”，摘要场所为“跨链桥 → 造币厂 → 汇兑所”

#### Scenario: 未知事件
- **WHEN** 收据里有 3 条来自同一未登记合约的未知事件
- **THEN** 显示一步“未识别事件 ×3”，带合约短地址

### Requirement: 收据缓存与请求预算
系统 SHALL 在内存中按网络和交易哈希缓存收据，最多 200 笔，先进先出。手续费 SHALL 由同一份收据计算。单次收据响应上限 200 KB，超出时提示到区块浏览器查看。请求 SHALL 走 `receipt` 令牌桶。收据 MUST NOT 写入任何持久存储。

#### Scenario: 球场不多发请求
- **WHEN** 在球场打开一笔转账的详情卡并展开“整笔交易”
- **THEN** 整个过程只发 1 次 eth_getTransactionReceipt

### Requirement: 整笔交易区块
球场详情卡和场所详情卡 SHALL 在有合法交易哈希时显示默认收起的“整笔交易”区块：一句摘要（事件数、途经场所、手续费、成功或失败）和步骤列表。场所详情卡 SHALL 只在展开时读取收据，失败时提供重试。场所名 SHALL 可点击，点击后回到城市地图并聚焦该场所。链上数据 MUST NOT 写入 innerHTML。中英文案齐全。

#### Scenario: 场所里展开
- **WHEN** 在金店的流水里打开一笔成交，展开“整笔交易”
- **THEN** 读取 1 次收据，显示摘要与步骤；再次展开同一笔不再请求

#### Scenario: 点场所名
- **WHEN** 在“整笔交易”里点“跨链桥”
- **THEN** 回到城市地图并聚焦跨链桥

### Requirement: 加减流动性步骤
交易解剖 SHALL 把流动性非零的 V4 `ModifyLiquidity`、V3 `Mint`、V3 `Burn` 解成“加流动性”或“撤流动性”步骤，归入 `dock` 场所。流动性为 0 的 Burn MUST 不单独成步。

#### Scenario: 撤流动性交易
- **WHEN** 打开一笔 V4 撤流动性交易的解剖
- **THEN** 步骤里有一条“撤流动性”，场所列表包含流动性码头

### Requirement: 新交易池上线步骤
交易解剖 SHALL 把 V4 PoolManager 的 `Initialize` 解成“新交易池上线”步骤，归入 `exchange` 场所，写明交易对（未登记代币用地址缩写）。

#### Scenario: 新交易池
- **WHEN** 打开一笔包含 V4 `Initialize` 的交易解剖
- **THEN** 步骤里有一条“新交易池上线”，场所列表包含交易所

### Requirement: 代理身份步骤
交易解剖 SHALL 把 ERC-8004 身份、声誉、验证注册表的事件解成“代理登记”“代理资料变更”“代理评价”“代理验证”步骤，归入 `agents` 场所，只写代理编号，不写任何字符串内容。

#### Scenario: 代理登记交易
- **WHEN** 打开一笔包含 `Registered` 的交易解剖
- **THEN** 步骤里有一条“代理登记 #agentId”，场所列表包含代理人事务所

### Requirement: 借贷步骤
交易解剖 SHALL 把借贷市场合约的事件解成“借贷存款”“借贷取款”“借款”“还款”“存入抵押”“取回抵押”“清算”“计息”步骤，归入 `lending` 场所，金额按代币表换算，未知代币只写地址缩写。

#### Scenario: 借款交易
- **WHEN** 打开一笔包含 Borrow 的交易解剖
- **THEN** 步骤里有一条“借款”及金额，场所列表包含借贷行

