## MODIFIED Requirements

### Requirement: 原因识别
系统 SHALL 用城市总线给出的原因显示铸造或销毁的来由：`cctp-in` / `cctp-out` 显示为“跨链入城 / 跨链出城”，`gateway-in` / `gateway-out` 显示为“金库调拨 / 金库转出”，`other` 显示为“其他”。总线尚未给出原因时 SHALL 显示“待识别”，收到 `supply.reason` 后就地更新流水标签，并让后续硬币改走对应的传送带。造币厂 MUST NOT 为原因识别单独读取 receipt。详情卡 SHALL 列出判定所依据的日志（合约角色、日志序号）。

#### Scenario: 跨链入城
- **WHEN** 某次铸造的同一交易里有 MintAndWithdraw
- **THEN** 原因为“跨链入城”，硬币沿“跨链桥”传送带流出，详情卡列出该日志的合约角色和日志序号

#### Scenario: 不读 receipt
- **WHEN** 用户在造币厂打开 10 张详情卡
- **THEN** 没有发出任何 `eth_getTransactionReceipt` 请求

## ADDED Requirements

### Requirement: 场所金额显示
系统 SHALL 与跨链桥共用金额格式。记分牌、流水和跑马灯固定两位小数，绝对值达到一万时使用中文“万”或英文 K/M 缩写。详情卡金额 SHALL 保留完整六位小数。

#### Scenario: 中文金额显示
- **WHEN** 一笔铸造金额为 250,000 USDC
- **THEN** 流水显示“+25.00万 USDC”，详情卡显示“250,000.000000”
