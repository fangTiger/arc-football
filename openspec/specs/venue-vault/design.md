## Decisions

### D1 事件
- `vault` 复合事件按交易聚合：
  - `deposit`：token、depositor、sender、value；
  - `withdraw`：token、depositor、destinationDomain、destinationRecipient、value、fee，与跨链桥的 `bridge out gateway` 是同一条日志的两种视角；
  - `batch`：三个 indexed 参数；
  - `credit`：token、recipient、sourceDomain、value。
- BatchProcessed 核实方法：用 `tests/fixtures/city/bridge.json` 里的 2 笔批处理交易，看同一交易里的其他日志（Transfer、Burn）与参数的对应关系。确定后在详情卡上命名；不确定就按原始字段显示。
- 金额只计 USDC，非 USDC 的单独计数。

#### 核实结论

- 样本中的两笔批处理交易（`0xc423…9173`、`0x45db…24f6`）分别只保留了一条 GatewayWallet 的 `BatchProcessed`。两笔交易均没有同交易的 `Transfer` 或 `Burn` 可供交叉比对，`data` 均为 `0x`。
- `topic[1]` 是两笔不同的 32 字节批次标识，界面按既定用词显示为「批次哈希」，车身印去掉 `0x` 后的前六位。样本无法证明标识的生成算法。
- `topic[3]` 解出的地址在两笔中均为 Arc USDC，与同份样本其他交易的 USDC `Transfer`、`Burn` 发出合约一致。公开合约的该位置为批次代币地址，因此可标作「代币」，详情同时保留原始地址。
- `topic[2]` 两笔均为 `0x17759267aac630cdacf6297ab5e110e776fde5bb`。公开源码将此位置称为 signer，样本没有签名恢复或同交易资金流证据可独立核实该地址的角色，详情仍显示「原始字段 topic[2]」和「字段含义待核实」。[公开合约事件声明](https://github.com/circlefin/evm-gateway-contracts/blob/master/src/modules/wallet/Batches.sol)

### D2 场景
- 地下金库大厅：
  - 直径 8 米的圆形金库门，带齿轮和辐条，门上有净流入指针表；
  - 左墙铺满气动管道，胶囊在管里流动，用 InstancedMesh；
  - 右侧是存款窗口；后方是侧门车道，运钞车复用跨链桥的车模。
  - 质感：混凝土、钢、铜；冷色顶灯，金库门处一盏暖色重点光加实时阴影。
- 预算：高档 ≤250 draw call、≤25 万三角面。

### D3 周期与日报
- 营业日 60 分钟，按整点对齐。
- 日报的主视觉是桑基图（来源链 → 金库 → 目的链），用 Canvas 自己画，不新增依赖。

### D4 与造币厂的配对
- `vault.credit` 与同一交易里的 `mint`（`reason: gateway-in`），以及 `vault.withdraw` 与 `burn`（`gateway-out`），在深挖页里列成配对表；没有配对上的标“未配对”。
