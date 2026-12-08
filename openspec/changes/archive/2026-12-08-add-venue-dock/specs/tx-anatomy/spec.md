## ADDED Requirements

### Requirement: 加减流动性步骤
交易解剖 SHALL 把流动性非零的 V4 `ModifyLiquidity`、V3 `Mint`、V3 `Burn` 解成“加流动性”或“撤流动性”步骤，归入 `dock` 场所。流动性为 0 的 Burn MUST 不单独成步。

#### Scenario: 撤流动性交易
- **WHEN** 打开一笔 V4 撤流动性交易的解剖
- **THEN** 步骤里有一条“撤流动性”，场所列表包含流动性码头
