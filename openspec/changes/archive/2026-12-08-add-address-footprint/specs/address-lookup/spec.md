## ADDED Requirements

### Requirement: 城市足迹
查地址面板 SHALL 在摘要下显示“城市足迹”，用已读到的 USDC 转账对手方，按已登记合约归到场所：零地址归造币厂（转入为铸造到账，转出为销毁），CCTP 合约归跨链桥，Gateway 合约归金库，FxEscrow 归汇兑所，V4 PoolManager 归夜市，cirBTC 池子归金店，Wirex 合约归邮局，其余对手方归体育场。每个场所 SHALL 显示笔数、转入和转出金额以及最近一次的区块时间（可估算）。场所名 SHALL 可点击，点击后回到城市地图并聚焦该场所（城市关闭时不显示按钮）。归类 MUST 是纯函数，MUST NOT 发出新的网络请求。面板 SHALL 写明口径：只按 USDC 转账对手方识别。链上数据 MUST NOT 写入 innerHTML。

#### Scenario: 跨链入城后去汇兑所
- **WHEN** 查一个地址，它收到过零地址铸造的 1,000 USDC，又转给 FxEscrow 500 USDC
- **THEN** 城市足迹按最近区块从新到旧列出汇兑所（转出 1 笔 500 USDC）和造币厂（转入 1 笔 1,000 USDC），体育场不计这两笔

#### Scenario: 场所排序
- **WHEN** 已读往来涉及多个场所，也包含普通地址之间的转账
- **THEN** 非体育场场所按最近区块从新到旧排列，体育场始终排在最后

#### Scenario: 扫描中更新
- **WHEN** 历史扫描继续读到更早的转账
- **THEN** 城市足迹的笔数和金额随之更新，且不额外请求

#### Scenario: 点击场所
- **WHEN** 在城市足迹里点“汇兑所”
- **THEN** 回到城市地图并聚焦汇兑所
