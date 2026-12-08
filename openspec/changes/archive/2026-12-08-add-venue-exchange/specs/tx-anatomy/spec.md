## ADDED Requirements

### Requirement: 新交易池上线步骤
交易解剖 SHALL 把 V4 PoolManager 的 `Initialize` 解成“新交易池上线”步骤，归入 `exchange` 场所，写明交易对（未登记代币用地址缩写）。

#### Scenario: 新交易池
- **WHEN** 打开一笔包含 V4 `Initialize` 的交易解剖
- **THEN** 步骤里有一条“新交易池上线”，场所列表包含交易所
