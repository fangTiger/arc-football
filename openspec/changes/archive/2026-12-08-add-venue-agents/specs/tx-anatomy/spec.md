## ADDED Requirements

### Requirement: 代理身份步骤
交易解剖 SHALL 把 ERC-8004 身份、声誉、验证注册表的事件解成“代理登记”“代理资料变更”“代理评价”“代理验证”步骤，归入 `agents` 场所，只写代理编号，不写任何字符串内容。

#### Scenario: 代理登记交易
- **WHEN** 打开一笔包含 `Registered` 的交易解剖
- **THEN** 步骤里有一条“代理登记 #agentId”，场所列表包含代理人事务所
