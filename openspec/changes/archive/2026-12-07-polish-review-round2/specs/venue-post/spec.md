## MODIFIED Requirements

### Requirement: 邮局事件与动作
系统 SHALL 从 FundsManagement 的 OutgoingTransactionProcessed / IncomingTransactionProcessed 和 Accounts 的 UserAccountCreated 日志产出邮局动作：
- 出账为“寄出”：一封信盖上币种邮戳、贴上类型邮票，投进对应币种的邮袋（EUR、USD、GBP、SGD、其他）；
- 入账为“收到”：邮递员把信送回信格墙；
- 开户为“新信箱”：墙上多一个信箱。

金额 SHALL 以事件里的法币金额（18 位小数）和 ISO 币种为准，不换算成 USDC。不认识的交易类型在流水、详情摘要、跑马灯和报告里 SHALL 一律显示“其他”，链上原文只出现在“技术细节”里。reducer MUST 是纯函数，每个动作带 `ref` 和 `reason`，同一 ref 只计一次。

#### Scenario: 一笔刷卡
- **WHEN** 读到一条 OutgoingTransactionProcessed，类型为 `Card-Debit-POS`，币种 `EUR`，金额 `10e18`
- **THEN** 一封盖着 EUR 邮戳、贴着“刷卡”邮票的信投进 EUR 邮袋，记分牌的寄出笔数加 1，EUR 金额加 10.00

#### Scenario: 不认识的币种
- **WHEN** 币种字段不是 3 个大写字母
- **THEN** 信投进“其他”邮袋，邮戳显示“?”
