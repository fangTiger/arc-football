# 邮局与跑腿码头核实记录（2026-12-07）

> 说明：除已核实的合约和 Wirex 运营账户外，其余钱包地址和交易哈希都已缩写，不在仓库里保存个人消费记录的完整定位信息。

Claude 和 Codex 两路独立调研：主网只读、小数据量。结论一致，两个场所的合约都属于 Wirex（持牌卡组织）。

- **邮局**：能做（Codex 判定为“有条件能做”，条件是隐私处理和读取预算，已写进 add-venue-post 的规范）；
- **跑腿码头**：Wirex 内部委托单结算，不是开放的跨链意图市场，从地图撤下。

---

## 附录 A：Claude 调研全文

### 邮局与跑腿码头可行性调研（Claude，身份溯源）

> 调研时间：2026-12-07（UTC 12-06）。Arc 主网 RPC 共 51 次（上限 150，间隔 ≥1.6 秒）。说明里给的 `https://rpc.arc.network` 解析不到（ENOTFOUND），所以改用项目一直在用的 `https://rpc.mainnet.arc.io`（chainId 0x13b2 = 5042）。另外查了 4 次 Base 公共 RPC（`mainnet.base.org`）：读 Wirex 在 Base 上的注册表，并取两个实现合约的地址，用来找已验证源码，不涉及 Arc。
> 每次 getLogs 都带 address 过滤，区块范围 ≤2000，过滤条件里没有用 `0xffff…fffe`。只读，不连钱包，没改项目文件。
> 脚本和原始数据都在 本机临时目录（未入库）（s1–s5.mjs、an*.py、s*.json、dl/）。
> 标记：【已核实】有链上调用、收据或已验证源码直接证明；【推断】依据间接证据。

## 结论速览
- **邮局：能做。** 合约属于持牌卡组织 Wirex 的 BaaS 后台，这一点【已核实】：Wirex 官方文档公布了 Arc 主网的 ContractRegistry，对它做 eth_call 得到 `FundsManagement = 0xc1db…7c4a`，实现源码已在 Sourcify 验证。事件里有交易类型字符串（Card-Debit-POS、ePOS、ATM、SEPA 等）、ISO 币种 bytes3 和 18 位小数金额。活动来自真实用户：8.4 分钟内 178 个不同钱包，币种组合随全球时区变化。唯一要注意的是隐私展示方式。
- **跑腿码头：有条件能做。** 合约是 Wirex 注册表里的 `AnimusSettler`（IntentSettler），【已核实】。它**不是公开的跨链意图市场**，而是 Wirex App 内部的"委托单结算器"，共 10 种单型：充值、提现、兑换、返现、理财、借贷等。接单方几乎都是 Wirex 自己的 solver 和 reporter。可以做成"Wirex 委托柜台"，但不能演成"多家快递竞争"。返现单会成批爆发（12 小时前的样本里 17 分钟 991 笔），需要聚合。"跨链桥摩托快递"降级方案只对提现、充值两类单成立，不建议作为主方案。

---

## 邮局

### 身份
- **项目：Wirex**（卡组织、稳定币新银行，产品为 Wirex Pay / Wirex One / BaaS）。【已核实】
  - Wirex 文档 https://docs.wirexapp.com/docs/retail-environments 的 "Supported Chains" 表列出：`Arc | 5042 | ContractRegistry 0xC067b4cd7d902f0AD64731a7Fa7821C42efBF0A6`。
  - 对该注册表做 `eth_call contracts()`，结果在 s2.json，与本任务相关的条目：
    - `FundsManagement = 0xc1DB5B459BBaF9aEDB52E71937566856FeE67C4A`（出账、入账）
    - `ExecutionDelayPolicy = 0x8C0e2BcA072F314d6AaC7ac9A8Dc6fe16ed1D100`（ErcApprovalExecuted）
    - `Accounts = 0xd1712D826e8CBd0208da1F10d8a85484C2c77564`（就是说明里要找的 `0xd1712d82…` 完整地址）
    - `FundsBuffer = 0xC92531aAc48692F1E2fC8c1Ada8997433B952215`（资金池）
    - `FundsManagementOracle = 0x467F3ACD346A3Aa56F612820367023B94dC73d3f`（oracle）
  - 注册表 `admin() = 0xa804691Ac19f24153B197d34894cC88a262beaE7`，它同时是 FundsManagement 实现合约的部署者（Sourcify deployment 字段）。
- **合约结构**【已核实】：
  - `0xc1db…` 是 OZ TransparentUpgradeableProxy。Sourcify 5042 exact_match，部署者 `0xA7E41d5680dE394EaA2ed417169DFf56840Fb3EE`，部署块 4538360。
  - EIP-1967 实现槽指向 `0xA4C422F45dD7049Be58607f848B067af4373C5D6`。Sourcify 5042 已验证为 `contracts/implementation/fundsManagement/FundsManagement.sol:FundsManagement`，部署块 34301395，部署者 `0xa804…eaE7`。
  - 源码里引用了 Kernel(ERC-7579) 智能钱包、`CrossmintDepositWallet`、`PyreUSD`、WUSD/WEUR 合成币，与 Wirex 文档描述的架构一致：FundsManagement 是"Executor module for oracle transactions"，见 https://docs.wirexapp.com/docs/retail-abi-reference 。
  - `0x8c0e…` 和 `0xd171…` 的 ProxyAdmin（`0xef79…88da` 等）`owner()` 都是 `0xa804…eaE7`。
- **旁证**：GitHub `stellar-experimental/contract-wasms` 里有 Wirex 的 Stellar 版合约，含同名事件 `IncomingTransactionProcessed/OutgoingTransactionProcessed`，以及交易类型 `Pos/Atm/Epos/MoneyTransfer` 和 "Card wallet"。Wirex 在 Stellar 上也有生产注册表。

### 事件签名与字段（来源：Sourcify 已验证的 FundsManagement ABI 和源码）【已核实】
```
OutgoingTransactionProcessed(bytes16 transactionID, bytes16 operationID, bytes32 transactionType,
    bytes3 transactionCurrency, address transactionToken, uint256 transactionAmount,
    address sourceWallet, address sourceToken, uint256 sourceAmount, uint256 createdAt)
  topic0 = 0x3b82ed17e636ef640e09686b7ce8c33e66435a7881426bf859c95b838108ac42（无 indexed 字段，数据 320 字节）
IncomingTransactionProcessed(...同上，后三个字段为 targetWallet, targetToken, targetAmount, createdAt)
  topic0 = 0x9f767eb2dcbb0e39d85424879fb9d0820808be50b2b1035f150d672fbfaa1be0
```
| 字段 | 含义与单位（源码 NatSpec 加实测） |
|---|---|
| transactionID / operationID | 链下交易和子操作的 UUID（bytes16） |
| transactionType | **bytes32 右补零的 ASCII 字符串**。实测取值：`Card-Debit-POS`、`Card-Debit-ePOS`、`Card-Debit-ATM`、`OCT-Debit`、`BT-Debit-Sepa`、`BT-Debit-FasterPayments`；入账有 `Card-Credit-ePOS`、`Card-Credit-POS`、`OnRamp-Credit-Card`、`BT-Credit-Sepa`、`BT-Credit-FasterPayments`、`OCT-Credit-Reverse`、`Card-Credit-MoneyTransfer` |
| transactionCurrency | **bytes3 的 ISO 4217 代码**（不是枚举），如 EUR、USD、GBP、SGD、AUD、HKD、NZD |
| transactionToken | 源码注释为 "logical"。实测几乎全是 `0x0`，表示法币交易本身，不是链上代币 |
| transactionAmount | 法币金额，**18 位小数**（实测 `10e18` = 10 EUR） |
| sourceWallet / targetWallet | 用户的 Kernel 智能钱包 |
| sourceToken / targetToken | 实际扣款或入账的链上代币。链上读到的 `symbol()`：`0x8cd7…23a3 = AEUR`、`0xf5b0…be09 = AUSD`、`0xa073…f41a = AGBP`、`0xb933…ee36 = WUSD`，**都是 18 位小数** |
| sourceAmount / targetAmount | 代币数量，18 位小数。跨币种时含换汇和手续费，例如 59 USD 对应扣 59.295 AUSD |
| createdAt | **毫秒级 Unix 时间戳**（1796574106867），比出块时间早约 1–3 秒 |

其他事件（topic0 查自 openchain 签名库，并与已验证的 Accounts 实现 `0x542F3BF1…9e1F` 的 ABI 对上）：
- `Accounts.UserAccountCreated(bytes16 parentEntity, address owner)`，topic0 `0x91bca814…`，即开户；`WalletLinked(bytes16 parentEntity, address owner, address wallet)`，topic0 `0xb0f99d77…`，即绑定钱包。【已核实】
- `ExecutionDelayPolicy.ErcApprovalExecuted(bytes16, address, address, address)`，topic0 `0x39bf1738d6da…`。Arc 和 Base 上的实现都没有验证源码，字段名靠样例推断：`(parentEntity, wallet, token, spender)`。在 8.4 分钟样本里，32 条的 spender **全部是 AnimusSettler**，所以它其实是**跑腿码头开单前的代币授权**，不属于邮局。【字段名为推断】
- 所有开户和授权样本的 `parentEntity` 都是 `0x…0100`，推断是 Wirex 自营零售的实体编号，暂未看到第三方 BaaS 伙伴。【推断】

### 收据核对（4 笔）【已核实】
| tx | 事件解码 | 收据里的实际转账 |
|---|---|---|
| `0xa991…8832` | Out, Card-Debit-POS, EUR 10.0, AEUR 10.0 | AEUR 10.0：用户钱包 `0x5c83…` 转入 FundsBuffer `0xC925…` |
| `0x5212…240c` | Out, OCT-Debit, USD 59.0, AUSD 59.295 | AUSD 59.295：`0x4aa3…` 转入 FundsBuffer |
| `0xaaeb…97ad` | Out, BT-Debit-Sepa, EUR 1638.44, AEUR 1638.44 | AEUR 1638.44：`0x2b4e…` 转入 FundsBuffer |
| `0xd71f…50b8` | In, Card-Credit-ePOS, EUR 0.41, AEUR 0.409999 | AEUR：FundsBuffer 转给 `0x5fab…` |

- 4 笔交易的 `from` 都是 `0x467F3ACD…3d3f`（注册表里的 FundsManagementOracle），`to` 都是 FundsManagement。这与源码里的 `onlyOracle` 一致。
- **更正摸底结论**：收据里**没有** `0xffff…fffe` 原生 USDC 系统日志。资金以 AEUR/AUSD/AGBP 这些 ERC-20 合成币在用户钱包和 FundsBuffer 之间流动。之前"`token==0x0` 当作原生 USDC 按 18 位换 6 位"（设计文档的假设 A4）**不成立**：`0x0` 是"逻辑币种"占位，transactionAmount 就是法币金额。

### 活动真实性
- **发送方唯一（oracle）是架构使然，不是刷量**。链下卡组织每处理一笔，就由 oracle 上链记账一笔。
- 样本 A（UTC 12-06 16:21，8.4 分钟）：出账 206 笔（24.5 笔/分），涉及 **178 个不同钱包**；入账 20 笔，19 个钱包。类型分布：POS 104、ePOS 72、OCT 16、SEPA 10、ATM 3。币种：EUR 175、USD 21、GBP 9、SGD 1。
- 样本 B（UTC 12-06 04:16，16.9 分钟）：出账 82 笔（4.9 笔/分），73 个钱包；币种 EUR 53、**SGD 16、AUD 4、HKD 2、NZD 1**，GBP 4、USD 2。入账 39 笔。
  - **欧洲深夜时亚太币种占比明显上升**，符合真实的全球刷卡作息。
- 金额：分位数约 0.10 / 5.8 / 15.3 / 45 / 93（90%），最大约 1903。整数金额只占 30%，其余都是 4.59、8.07 这类零碎价格，像真实消费。
- 时间间隔：相邻出账多在 0–10 个区块（约 0.5 秒/块）之间，近似随机到达，没有固定周期。
- 唯一的异常点是钱包 `0x4aa3…ec55`：8 分钟内 14 笔 `OCT-Debit USD`，金额 17 到 117 的整数。推断是某个用户或企业在批量推送到卡（push-to-card），占比很小，不影响整体判断。【推断】

### 可行性
- 读取成本：只订阅 `address=0xc1db…` 加 topic0 ∈ {Out, In}。2000 块（约 17 分钟）实测 121 条、约 130 KB；高峰时 2000 块约 450 条、约 0.45 MB。按 10–20 秒轮询，每次几 KB，**又稳又便宜**。
- 字段足够做动画和周期报告：交易类型（刷卡、网购、ATM、银行转账、推送到卡、入金）、币种、法币金额、代币和毫秒时间都有。
- **隐私（必须遵守）**：每条记录都是真人的刷卡消费，钱包地址可以把同一个人的消费串起来。展示时**不显示钱包地址，不提供"按钱包查看"**，金额按档位显示，或者只在汇总里出现。交易哈希只放在详情里，并加说明。

### 证据清单
- Wirex 文档的 Arc 注册表：https://docs.wirexapp.com/docs/retail-environments
- 注册表 eth_call 结果：`claude/s2.json`
- Sourcify：https://sourcify.dev/server/v2/contract/5042/0xc1db5b459bbaf9aedb52e71937566856fee67c4a （代理）、 https://sourcify.dev/server/v2/contract/5042/0xa4c422f45dd7049be58607f848b067af4373c5d6 （FundsManagement 实现）、 https://sourcify.dev/server/v2/contract/5042/0xd1712d826e8cbd0208da1f10d8a85484c2c77564 （Accounts 代理，实现 `0x542F3BF1…`）
- 收据：上表 4 笔（`claude/s4.json`）；日志样本：`claude/s3.json`、`claude/s5.json`
- 签名库：openchain lookup（`claude/dl/openchain.json`）

---

## 跑腿码头

### 身份
- **`0x03a13352…7b75` = Wirex 注册表里的 `AnimusSettler`**，Arc 和 Base 两个注册表都登记了这个地址。【已核实】
  - Arc 代理部署者 `0xA7E41d…b3EE`，部署块 4755813，与 FundsManagement 代理的部署者相同。
  - ProxyAdmin `0xb311…0757` 的 `owner()` 是 `0xa804…eaE7`（Wirex 管理员）。
- **源码**：Arc 上的实现 `0xE4d87cF7…86Db` **没有验证**。同一代理地址在 Base 上的实现 `0xede5…306b` 已在 Sourcify 8453 验证，是 `src/IntentSettler.sol:IntentSettler`，部署者也是 `0xa804…eaE7`。
  - Arc 日志里 6 个 topic0 与这份源码的事件签名逐一对上，单型和数据布局也与观测一致。因此"Arc 实现 ≈ Base 已验证的 IntentSettler"属于**高可信推断**。
- **`0xb7a820d7…9cd8`**：注册表里没有它，但它的 ProxyAdmin `0x84e5…1816` 的 `owner()` 同样是 `0xa804…eaE7`。它只发出 `ProofSubmitted(bytes32 intentId, address validator)`，并且总是在同一笔交易里先于 IntentFulfilled 出现。与源码中 `IProofVerifier.submitProof(bytes32 intentId, address validator)` 对应，即**ProofVerifier（验证人投票合约）**。【推断，依据较强】
- 参与方都在 Wirex 注册表里：
  - 提交证明的是 `0x8E3B02a3…FE77`，注册名 `MonitorBalanceValidatorW`；
  - 主 solver 是 `0xe2F1A529…3281`，Arc 注册名 `MonitorBalanceSolverW`，Base 注册名 `AnimusSolverW`；
  - 兑换的出货方是 `0x93ab7CA8…18bD`（`AnimusSolverN`）。
- "Animus" 在公开网页和 GitHub 上搜不到资料，可以确定是 Wirex 的内部系统名。

### 事件签名与字段（Base 已验证源码）【签名已核实；Arc 语义为高可信推断】
```
IntentOpened   (bytes32 indexed id, uint8 indexed intentType, address indexed user,   bytes intentData)   0x33ad71bd…9615
IntentClaimed  (bytes32 indexed id, uint8 indexed intentType, address indexed solver)                    0xd1c54aff…bdd9
IntentResolved (bytes32 indexed id, uint8 indexed intentType, address indexed solver, bytes proof)       0x34d2ba98…c0c3
IntentFulfilled(bytes32 indexed id, uint8 indexed intentType, address indexed solver,
                uint256 resultingBalanceTokenIn, uint256 resultingBalanceTokenOut)                        0xc48e9d51…43ae
IntentCancelled(bytes32 indexed id, uint8 indexed intentType, address indexed user, uint256, uint256)    0xe2fdad92…9302
ProofSubmitted (bytes32 intentId, address validator)  —— 在 0xb7a8…                                       0xb437d53b…ccc8
```
- `intentData = abi.encode(Intent{uint8 intentType, address tokenIn, uint256 amountIn, address tokenOut, uint256 amountOut, address recipient, uint32 fillDeadline, bytes orderData})`。实测金额都是 18 位小数，fillDeadline 为开单时间加 24 小时。
- **intentType（源码常量）与 Arc 实测笔数**（括号内依次为样本 A 8.4 分钟 / 样本 B 16.9 分钟）：
  - 1 提现 WITHDRAWAL（9/6）：锁 ABTC，在目标链交付真币，orderData 含 destChainId。
  - 2 充值 DEPOSIT（22/10）：链下入金后铸造 AUSD，orderData 里实测能读到源链名字符串 `"Ethereum"`。
  - 3 兑换 SWAP（11/6）：例如 AEUR 换 ABTC。
  - 4 返现 CRYPTOBACK（7/**991**）：发放 AWORP 积分。
  - 5 理财申购 XACCOUNT_INVEST、6 理财赎回 XACCOUNT_REDEEM、7 抵押借款 LOAN_COLLATERALIZE、9 积分兑换 CRYPTOBACK_REDEEM（AWORP 1:1 换 AUSD）。
  - 8 还款、10 清算返还：两个样本里都没出现。
- **IntentFulfilled 的两个 uint256 不是成交量**，是用户在履约后的 tokenIn 和 tokenOut **余额**（源码 `_resultingBalance(token, user)`）。实测 tx `0x26e4…` 的事件值是 871.89 和 0.553，而同一收据里实际转账是 13128.70 AUSD 和 0.2758 ABTC，印证了这一点。成交量要从 IntentOpened 的 amountIn/amountOut 或收据里的 Transfer 取。
- 链上读到的代币 `symbol()`：`0x7ce5…9e4d = ABTC`、`0x26d1…e644 = AWORP`，另有 AUSD、AEUR，都是 18 位小数。

### 收据核对（5 笔）【已核实】
| tx | 内容 |
|---|---|
| `0x7fa5…ea1f` | 4337 bundler `0xb1bc…` 调用 EntryPoint v0.7。用户钱包 `0x9700…` 先 ErcApprovalExecuted 加 Approval，再把 1999.9956 AEUR 转入 Settler，然后发出 IntentOpened（type 3 兑换，tokenOut ABTC ≥0.04513） |
| `0x954c…d5f5` | `0xe2f1…`（SolverW）直接发交易，IntentClaimed（type 3） |
| `0xa602…3251` | SolverW 发出 IntentResolved（type 3），proof 224 字节 |
| `0x26e4…9be3` | 验证人 `0x8e3b…` 发交易：ProofSubmitted，Settler 把 13128.70 AUSD 转给 SolverN，SolverN 把 0.27582 ABTC 转给用户 `0xee7e…`，最后发出 IntentFulfilled |
| `0x481c…d61c` | 新用户经 4337 部署 Kernel 钱包，触发 Accounts.UserAccountCreated、WalletLinked 和 ParentEntityMembershipOpened（邮局"开户"的佐证） |

生命周期（样本 A 里开单在窗口内的 71 单）：`Opened→Claimed→Resolved→Proof+Fulfilled` 41 单；`Opened→Proof+Fulfilled` 29 单，均为免锁、reporter 自动交付的类型 2 和 4；`Opened→Claimed→Cancelled` 1 单。开单到履约的中位数约 9 个区块（约 5 秒），最长约 380 个区块（约 3 分钟）。

### 活动真实性
- **开单方是真实用户**。样本 A 有 53 个不同的开单地址，其中 16 个同时出现在邮局刷卡钱包里；样本 B 有 702 个不同地址。用户通过 4337 bundler 发起。
- **接单方是 Wirex 自己**。类型 1、3、5、6、7、9 全部由 `0xe2f1…`（SolverW）承接；类型 2、4 由 4 个 reporter 地址（`0x574d…`、`0x8031…`、`0x92df…`、`0x9a00…`）轮流交付，样本 B 里各约 248 单，明显是负载均衡的后台进程【推断】。证明人只有 `0x8e3b…` 一个。
- 结论：用户需求真实，但**"市场"是单一运营方的后台流水线，不是开放的 solver 竞争**。返现（type 4）会成批发放，样本 B 里 17 分钟 991 笔，约 60 笔/分，是批处理任务，不代表用户实时活动。
- 摸底时"约 13 单/分"只是某个时段的值。实测样本 A 约 8.4 单/分，样本 B 因为返现批次约 60 单/分，波动很大。

### 可行性
- 读取成本：只取 Settler，topic0 ∈ {Opened, Fulfilled}。平时 2000 块约 150–300 条、0.3 MB 以内；**返现批次时 2000 块实测 2036 条、2.48 MB**。所以必须按 topic 过滤、缩小轮询窗口（例如每次 ≤200 块），并对 type 4 只计数、不逐条解码。
- 有意义的字段：单型（10 种，可直接映射成不同"差事"）、代币和金额（AUSD/AEUR/ABTC/AWORP）、各阶段时间差（接单、送达、盖章）、solver 身份（W/N/C）。充值和提现的 orderData 里有源链或目标链信息，但格式由链下解析，只能启发式解码，例如能读到 `"Ethereum"`。
- 风险：Arc 实现没有验证源码，Wirex 升级后语义可能变化。需要定期核对 topic0 和 intentType 的取值集合。

### 证据清单
- Arc 注册表 `contracts()`：`AnimusSettler = 0x03a13352…`、`AnimusSolverW/C/N`、`MonitorBalanceValidatorW = 0x8E3B…`（`claude/s2.json`）
- Base 注册表（mainnet.base.org，eth_call）：同名 `AnimusSettler = 0x03a13352…`，`AnimusSolverW = 0xe2F1…`
- Sourcify：https://sourcify.dev/server/v2/contract/8453/0xede5…306b （IntentSettler 已验证）、 https://sourcify.dev/server/v2/contract/5042/0x03a13352ef67977d1601ec1276e9bc27c0ee7b75 （Arc 代理已验证，部署者 `0xA7E41d…`）
- 4 个 ProxyAdmin 的 `owner()` 都是 `0xa804…eaE7`（`claude/s4.json`）
- 收据：上表 5 笔；签名库：openchain（`claude/dl/openchain.json`）

---

## 建议

### 邮局：做（第三批可以提前）
| 事件和字段 | 动画 |
|---|---|
| Outgoing + `Card-Debit-POS` | 柜台寄出普通信（实体店消费） |
| Outgoing + `Card-Debit-ePOS` | 寄出电子邮件或小包（网购） |
| Outgoing + `Card-Debit-ATM` | 取款窗口吐出现金信封 |
| Outgoing + `BT-Debit-*`（SEPA、FasterPayments） | 大邮袋上邮车（银行汇款） |
| Outgoing + `OCT-Debit` | 加急快信（推送到卡） |
| Incoming + `*-Credit-*`、`OnRamp-Credit-Card` | 邮递员带回来的信（退款或入金） |
| `transactionCurrency` | 邮戳文字 EUR、GBP、USD、SGD…，统计条显示本页币种占比 |
| `transactionAmount`（18 位小数） | 按档位决定信件大小，不显示精确金额 |
| Accounts.UserAccountCreated、WalletLinked | 墙上多出一个信箱 |

- 设计文档 4.2.11 要更正三处：
  - 应用身份改为 **Wirex**，可以写名字，因为官方文档公开了注册表；
  - 删掉"token==0x0 按原生 USDC 换算（A4）"，金额统一按 18 位小数，结算代币是 AEUR/AUSD/AGBP；
  - `0x8c0e…` 的 ErcApprovalExecuted 属于跑腿码头的开单授权，从邮局数据源里移除。
- 周期报告可以写：各交易类型笔数、币种占比、按时区的活跃曲线（亚太和欧洲交替）。不按钱包排名。

### 跑腿码头：有条件做，改名定位为"Wirex 委托柜台"
条件：
1. 说明文案写清楚这是 Wirex App 内部的委托结算，由 Wirex 自己的 solver 和验证人处理，不是开放的跨链意图市场；
2. 返现（type 4）只做聚合，比如"本批发放 N 份返现积分"，不逐单播放；
3. 轮询必须按 topic 过滤并控制窗口，防止单次 2.5 MB；
4. 在 Arc 实现验证源码之前，界面标注"依据 Base 上同名合约的已验证源码解读"。

| 事件 | 动画 |
|---|---|
| IntentOpened | 码头告示板钉上一张单子，颜色按单型：充值、提现、兑换、返现、理财、借贷、积分兑换 |
| IntentClaimed | 跑腿员（W 号或 N 号）揭下单子 |
| IntentResolved | 跑腿员交回送达凭证 |
| ProofSubmitted + IntentFulfilled | 验收官盖章，货物交到用户手上；兑换单显示"AEUR→ABTC"这类币对 |
| IntentCancelled | 单子作废 |
| 类型 1、2（提现、充值） | 可以额外派一辆"摩托"上跨链桥，见下 |

### 关于"跨链桥摩托快递"降级方案
- **不建议作为主方案。** 只有类型 1（提现）和 2（充值）真正跨链，在样本 A 占 44%，在样本 B 只占 1.6%。兑换、返现、理财、借贷都在 Arc 内部完成，演成跨链会误导观众。
- 可以作为**补充**：只给类型 1、2 加一辆摩托。充值的源链名可以从 orderData 启发式解码，例如 `"Ethereum"`；提现的 destChainId 也在 orderData 里，但格式没有公开，需要再抽几笔验证编码。

## 附录 B：Codex 调研全文

## 结论速览

- **邮局｜有条件能做。** 已核实是 Wirex 在 Arc 主网上的支付和账户模块。出入账与开户足够驱动场景。首版按业务币种计数、按结算代币分账。正式接入前需用可用的获准 RPC 实测轮询。
- **跑腿码头｜不能做成原设定的跨链意图专场。** 已核实样本包含 Wirex 同链资产兑换、铸造及奖励流程，且未获得可验证的跨链目的地和类型映射。改成 Wirex 意图处理场所有条件可做。若保留跨链定位，跨链桥的“摩托快递”可复用现有 CCTP 数据。

本次研究使用 Arc 主网链 ID 5042。指定 RPC `rpc.arc.network` 请求返回 `ENOTFOUND`，公共 DNS 也返回 `NXDOMAIN`。链上数据来自独立 Arc Explorer 的只读索引 REST、Sourcify 已验证字节码，以及 12 月 4 日原始摸底摘录。新统计复核固定 **34,973,795–34,975,794（含首尾，共 2,000 块）**，窗口内首末采到的事件时刻为 **12 月 6 日 16:18:45–16:35:36 UTC**。下列吞吐量按这个约 16.85 分钟的观测时段计算。逐地址分页跨过窗口下界，再用交易哈希和日志索引去重，截取固定区块范围。浏览器原始响应、请求记录与复算脚本在同目录的 codex（本机临时文件，未入库）。[公共 DNS 查询](https://dns.google/resolve?name=rpc.arc.network&type=A) · [Arc 官方网络参数](https://docs.arc.io/arc/references/connect-to-arc)

## 邮局

### 身份

- **已核实，Wirex Arc 生产环境的支付及账户模块。** `0xc1db5b459bbaf9aedb52e71937566856fee67c4a` 是 OpenZeppelin 透明代理，Sourcify 指向 `FundsManagement` 实现 `0xa4c422f45dd7049be58607f848b067af4373c5d6`。从 12 月 4 日原始日志锁定的第三个地址是 **`0xd1712d826e8cbd0208da1f10d8a85484c2c77564`**，其代理指向 `Accounts` 实现 `0x542f3bf17778f9bf3e299b908e2b2ce59a559e1f`。两个代理的部署参数分别解码为 `init(registry,fundsBuffer)` 和 `init(registry)`，共同指向 Wirex 文档公布的 Arc 生产注册表 `0xC067b4cd7d902f0AD64731a7Fa7821C42efBF0A6`。付款代理的初始 FundsBuffer 为 `0xc92531aac48692f1e2fc8c1ada8997433b952215`，也是下表多笔交易中的资金对手。Wirex 可以为不同产品和合作方处理支付，因此统计应归到 Wirex 支付基础设施，样本未提供足以识别每笔交易所属前端的证据。[Wirex 环境表](https://docs.wirexapp.com/docs/retail-environments) · [付款代理创建数据](https://sourcify.dev/server/v2/contract/5042/0xc1db5b459bbaf9aedb52e71937566856fee67c4a?fields=creationBytecode.transformationValues,proxyResolution,deployment) · [账户代理创建数据](https://sourcify.dev/server/v2/contract/5042/0xd1712d826e8cbd0208da1f10d8a85484c2c77564?fields=creationBytecode.transformationValues,proxyResolution,deployment)
- **已核实，`0x8c0e2bca072f314d6aac7ac9a8dc6fe16ed1d100` 的事件属于同一钱包授权流程。** 部署收据与另外两个代理指向同一个部署方 `0xa7e41d5680de394eaa2ed417169dff56840fb3ee`，初始 `Upgraded` 指向 `0xee57…a9c7`。其授权事件与 Wirex 正式 SDK 的 `ExecutionDelayPolicy` ABI 完全匹配，并在 ERC-4337 钱包的真实开单收据里先于标准 ERC-20 `Approval`。模块名根据 SDK 和部署关系判定，当前实现地址尚未核实。[授权代理部署收据](https://arc.exploreme.pro/api/v1/txs/0xe3f5…c001/logs) · [Wirex ABI 文档](https://docs.wirexapp.com/docs/retail-abi-reference) · [Wirex SDK 0.1.13](https://registry.npmjs.org/@wirexapp/wpay-baas-sdk/-/wpay-baas-sdk-0.1.13.tgz) · [授权和开单收据](https://arc.exploreme.pro/api/v1/txs/0xd238…6fbb/logs)

### 事件签名与字段

| 完整签名 | topic0 前缀 | 字段 |
| --- | --- | --- |
| `OutgoingTransactionProcessed(bytes16,bytes16,bytes32,bytes3,address,uint256,address,address,uint256,uint256)` | `0x3b82ed17` | 依次是业务交易 ID、业务操作 ID、零填充的交易类型字节串、ISO 币种三字节、计价代币地址、业务计价原始金额、付款钱包、扣款代币、扣款原始金额、业务创建时间。全部非索引。 |
| `IncomingTransactionProcessed(bytes16,bytes16,bytes32,bytes3,address,uint256,address,address,uint256,uint256)` | `0x9f767eb2` | 前六项同上。后四项是收款钱包、到账代币、到账原始金额及业务创建时间。全部非索引。 |
| `ErcApprovalExecuted(bytes16,address,address,address)` | `0x39bf1738` | 合作方或父实体 ID、授权钱包、代币地址、获授权地址。全部非索引。本事件无额度，需同笔 ERC-20 `Approval` 才能核实额度。 |
| `UserAccountCreated(bytes16,address)` | `0x91bca814` | 父实体 ID、账户所有者。全部非索引。 |
| `WalletLinked(bytes16,address,address)` | `0xb0f99d77` | 父实体 ID、所有者、绑定的智能钱包。全部非索引，同次开户可与 `UserAccountCreated` 同时出现。 |
| `WalletConfirmationStatusChanged(bytes16,address,uint8)` | `0x62b12f4f` | 父实体 ID、钱包、钱包确认状态枚举。全部非索引。仅作账户状态。 |

出入账的 `transactionCurrency` 在 ABI 中是 **`bytes3`**，样本解码为 EUR、USD、GBP、SGD。**样本的法币计价以 18 位精度编码**，例如 `60740000000000000000` 对应 60.74 EUR。结算侧原始金额按该代币的 `decimals` 解析，核实的 Animus USD（AUSD）、Animus EUR（AEUR）为 18 位。创建时间为 **Unix 毫秒**，比如 `1796318457089` 对应 17:20:57.089 UTC，同块浏览器秒时间为 17:20:57。对于币种和计价代币同时存在的事件，应按业务类型核对，例外样本 `0xace0…40d7` 同时带 USD 和 Arc 的 USDC 代币地址，计价原数仍为 `184.5 × 10^18`，实际收据是另一代币的铸造。计价代币为零地址在本样本通常表示法币计价，结算币要读 `sourceToken` 或 `targetToken`。Arc 原生 USDC 的 18 位和 ERC-20 USDC 接口的 6 位属于不同表示。收据里的 `0xffff…fffe` 可用于识别原生资金腿，本次抽到的 Wirex 出入账资金腿来自实际 ERC-20 合约。 [FundsManagement 核实源码与 ABI](https://sourcify.dev/server/v2/contract/5042/0xa4c422f45dd7049be58607f848b067af4373c5d6?fields=sources,abi) · [Accounts ABI](https://sourcify.dev/server/v2/contract/5042/0x542f3bf17778f9bf3e299b908e2b2ce59a559e1f?fields=abi) · [Wirex SEPA 金额格式](https://docs.wirexapp.com/docs/retail-sepa-bank-transfer) · [Arc USDC 表示](https://docs.arc.io/arc/references/connect-to-arc) · [USDC 计价例外收据](https://arc.exploreme.pro/api/v1/txs/0xace0…40d7/logs)

| 真实主网交易收据 | 对账结果 |
| --- | --- |
| [`0xafbe…cbad`，刷卡出账](https://arc.exploreme.pro/api/v1/txs/0xafbe…cbad/logs) | `Card-Debit-POS`，60.74 EUR，用户钱包向 FundsBuffer 转 65.707924599999999973 AUSD，和事件扣款金额逐位一致。 |
| [`0xcec4…307f`，SEPA 出账](https://arc.exploreme.pro/api/v1/txs/0xcec4…307f/logs) | `BT-Debit-Sepa`，63 EUR，另一个钱包向同一 FundsBuffer 转 63 AEUR。 |
| [`0x5923…1b9d`，SEPA 入账](https://arc.exploreme.pro/api/v1/txs/0x5923…1b9d/logs) | `BT-Credit-Sepa`，200 EUR，FundsBuffer 向目标钱包转 200 AEUR。另有 [100 EUR 入账](https://arc.exploreme.pro/api/v1/txs/0xf4cb…e875/logs) 同向到账。 |
| [`0x2bdc…471a`，开户绑钱包](https://arc.exploreme.pro/api/v1/txs/0x2bdc…471a/logs) | 同一收据含 `UserAccountCreated` 与 `WalletLinked`。对应同一父实体和所有者。 |

### 活动真实性

12 月 6 日样本 **411 次出账、47 次入账**，约 **24.4 和 2.8 次/分**。458 次事件的交易发送方都是 `0x467f3acd346a3aa56f612820367023b94dc73d3f`，与源码要求的处理 oracle 一致。付款或收款钱包有 **375 个**，最活跃钱包 29 次（6.3%）。458 条的业务类型与两项 ID 组合均不同。EUR 374、USD 50、GBP 31、SGD 3。335 条 EUR 出账的 P10 / 中位数 / P90 为 **2.40 / 14.18 / 100 EUR**，范围 0.04–1,739.39 EUR。39 条 EUR 入账的相应分位为 **1 / 100 / 500 EUR**，范围 0.04–4,197.76 EUR。完整分钟有 16–37 条，事件间隔中位数 1 秒、P90 为 5 秒。代币字段以 AEUR 214 次和 AUSD 211 次为主。样本符合**同一后台代发、多个业务钱包、金额和渠道多样**的生产支付模式。收据证明了链上价值转移，链下持卡人、真实人数和每笔银行最终结算情况仍不可见。 [付款日志分页入口](https://arc.exploreme.pro/api/v1/address/0xc1db5b459bbaf9aedb52e71937566856fee67c4a/logs?limit=100) · [付款交易分页入口](https://arc.exploreme.pro/api/v1/address/0xc1db5b459bbaf9aedb52e71937566856fee67c4a/txs?limit=100) · [Wirex 官方卡交易资金流](https://docs.wirexapp.com/docs/retail-card-transactions)

### 可行性

- 用三个已知地址与对应的完整 topic0 过滤，生产上按地址与其事件成组查询。支付核心报价、方向、代币和时间均来自事件本身，无需每笔查收据。用 `(txHash,logIndex)` 做链上去重。如需按业务交易次数汇总，另用 `transactionID`，因为一笔业务可以含多个 `operationID`。
- 该 2,000 块样本按标准 RPC 日志字段重建未压缩 JSON，核心出入账约 **477 kB**，三个地址全事件约 **594 kB**，末尾 30 块约 **8.4 kB**。实际 REST 的 100 条付款日志页约 **119 kB**。RPC 数字是序列化估算，指定端点 DNS 失败，实际 RPC 返回体、时延、限流和浏览器 CORS 仍待测。实时用约 20–50 块的短窗口，按游标续扫。历史报表用小窗累加或共享索引。
- 上线条件为验证允许使用的 RPC 与限流，维护代币精度白名单，并把原生 Transfer 限于抽样对账。出账 → 盖法币邮戳投信，入账 → 送信回局，`UserAccountCreated` → 点亮新信箱。授权和绑钱包作为辅助状态，去掉重复的开户闪动。每 30 分钟报告收发量、业务币种构成、分币种金额、按代币分别汇总的结算量和开户数。显示统计聚合值与交易哈希即可。

### 证据清单

- 主网注册表与明确字段名由 Wirex 官方文档和代理创建数据交叉证明。[生产环境](https://docs.wirexapp.com/docs/retail-environments) · [Wirex ABI](https://docs.wirexapp.com/docs/retail-abi-reference)
- 收据对照见上表。12 月 4 日原始摸底另找到 248 次出账、33 次入账和各 11 次开户、绑钱包，来自 8.504 分钟的分段抽样。旧日志摘录（本机临时文件，未入库）
- 实现和部署字节码证据已保存在 付款代理（本机临时文件，未入库） 与 账户代理（本机临时文件，未入库）。完整 topic0 由签名复算，并与真实收据原始日志逐条比对。离线验证结果（本机临时文件，未入库） · 交易解码（本机临时文件，未入库）

## 跑腿码头

### 身份

- **已核实为 Wirex 生态的意图处理与证明模块。** `0x03a13352ef67977d1601ec1276e9bc27c0ee7b75` 是透明代理。Sourcify 的链上字节码与代理源码精确匹配，含 EIP-1967 槽常量 `7f360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc54`，即将 implementation 槽常量入栈后执行 `SLOAD`。构造参数中的初始逻辑为 `0x5f70…0d95`，初始管理员所有者与邮局部署方同为 `0xa7e41d5680de394eaa2ed417169dff56840fb3ee`。独立索引识别的当前 implementation 是 `0x3cba…a631`。其部署地址 `0xa804691ac19f24153b197d34894cc88a262beae7` 同时部署了已验证的 Wirex 付款与账户实现。当前意图实现的 15,640 字节运行时代码复算 Keccak-256 为 `0xcf8c…6a1d`，含 `PUSH4 38aaba3d`、`PUSH4 bd66528a`、`PUSH4 797af627`，分别对应 `open`、`claim(bytes32)`、`confirm(bytes32)`。当前实现未获验证源码，索引给出的当前指向未用 RPC 槽重读。 [Sourcify 代理](https://sourcify.dev/server/v2/contract/5042/0x03a13352ef67977d1601ec1276e9bc27c0ee7b75?fields=runtimeBytecode.onchainBytecode,creationBytecode.transformationValues,deployment) · [独立索引的代理](https://arc.exploreme.pro/api/v1/contracts/0x03a13352ef67977d1601ec1276e9bc27c0ee7b75) · [当前实现代码](https://arc.exploreme.pro/api/v1/contracts/0x3cba…a631)
- **已核实，`0xb7a820d755cb00a38df9cd61e99dda639db89cd8` 负责同一意图的证明记录。** 部署者为 Wirex 同一部署地址，部署收据的初始 `Upgraded` 指向 `0x7319…8527`。同期 157 次 `ProofSubmitted` 都与同 ID 的 `IntentFulfilled` 同交易出现。两条证据并可定位由谁提交证明，证明负载及其外部校验规则仍缺源码。12 月 4 日两笔开单收据中的 Wirex `ErcApprovalExecuted` 直接授权给意图代理，且随后的 ERC-20 转账由账户进入代理。 [证明合约部署收据](https://arc.exploreme.pro/api/v1/txs/0x4cb6…202d/logs) · [Wirex 授权开单收据](https://arc.exploreme.pro/api/v1/txs/0x993c…6f9a/logs)

### 事件签名与字段

| 完整签名 | topic0 前缀 | 字段和证据边界 |
| --- | --- | --- |
| `IntentOpened(bytes32,uint8,address,bytes)` | `0x33ad71bd` | 索引字段是意图 ID、类型编号、开单账户。非索引 `bytes` 能按下述开单元组解码。 |
| `IntentFulfilled(bytes32,uint8,address,uint256,uint256)` | `0xc48e9d51` | 索引字段是意图 ID、类型、事件记录的执行方。两个非索引整数的精确含义和单位未核实。可见二者都为零而发生资金转移，也有第二个数与收款方实收不一致的案例。金额从验证过的实际代币转账取值。 |
| `IntentResolved(bytes32,uint8,address,bytes)` | `0x34d2ba98` | 索引字段是意图 ID、类型、处理方。非索引 `bytes` 记录处理负载，业务字段未获验证。类型 3 样本外层 `bytes` 为 160 字节。 |
| `IntentClaimed(bytes32,uint8,address)` | `0xd1c54aff` | 索引字段为意图 ID、类型、认领地址，无 data。样本的 `claim(bytes32)` 在履约前发生，适合做领取任务卡。 |
| `ProofSubmitted(bytes32,address)` | `0xb437d53b` | 索引字段为意图 ID、证明提交者，无 data。提交者地址可与该笔 `confirm` 外层发送方对上。 |

`open((uint8,address,uint256,address,uint256,address,uint32,bytes))` 的 selector 独立复算为 `0x38aaba3d`。157 条开单事件的 payload 均可用这个元组解码，第一项都和索引类型数一致。第二、三项对应输入代币及原始数量，在三笔 Escrow 收据中与 `Transfer` 一致。第四、五项在同链兑换样本中对应目标代币和开单时的约定原数，该数量和最后实收有差异。第六项样本为零或目标账户地址，可能属于收款配置，完整语义仍待源码。第七项在近期样本典型为开单后约 24 小时的 Unix 秒，推测是截止时间。第八项是业务扩展字节，字段未核实。金额按具体代币精度解析，验证的 AUSD、AEUR 使用 18 位。类型观察到 1、2、3、4、5、6、7、9，**不能作为目的链编号**。类型 3 的 AUSD→AEUR 在 Arc 同笔本地转账完成，类型 2 可见零地址铸造，类型 9 可见 AWORP 存入和 AUSD 目标金额。 [开单完整数据与代币转账](https://arc.exploreme.pro/api/v1/txs/0xd238…6fbb/logs) · [类型 2 铸造收据](https://arc-scan.org/tx/0xb5cc…4e3e/logs) · [类型 9 开单](https://arc.exploreme.pro/api/v1/txs/0xfab3…6ba4/logs)

| 真实主网收据 | 意图 `0xee30d4c3…7717e7` |
| --- | --- |
| [`0xd238…6fbb`，开单](https://arc.exploreme.pro/api/v1/txs/0xd238…6fbb/logs) | 17:20:59 UTC。Arc 智能账户经 ERC-4337 向代理存入 655.9501949 AUSD，`type=3`，目标资产 AEUR。 |
| [`0xf16f…d00c`，认领](https://arc.exploreme.pro/api/v1/txs/0xf16f…d00c/logs) | 17:21:00，`0xe2f1…3281` 认领。 |
| [`0x64c1…c03f`，处理](https://arc.exploreme.pro/api/v1/txs/0x64c1…303f/logs) | 17:21:05，同一地址提交 `IntentResolved`。 |
| [`0x721d…859f`，证明和履约](https://arc.exploreme.pro/api/v1/txs/0x721d…859f/logs) | 17:21:07，`0x8e3b…fe77` 发 `confirm`，同收据有 `ProofSubmitted` 和 `IntentFulfilled`、代理转出 655.9501949 AUSD 和向原钱包支付 603.469659999999999691 AEUR 的两条 Arc ERC-20 转账。开单至履约 8 秒。履约两个原数为 `709375033391815`、`603475243999999998467`，后者与 AEUR 实收原数不同。 |

### 活动真实性

12 月 6 日窗口观测到 **157 开单、157 履约、157 证明、98 认领、98 处理**，前三类各约 **9.3 次/分**。157 条开单覆盖 **102 个地址**，前两个地址各 9 次。直接与意图代理交互的 414 笔交易中，`0xe2f1…3281` 发 197 笔、`0x8e3b…fe77` 发 157 笔，另外 4 个地址共 60 笔。智能钱包经 EntryPoint 发起的开单应读事件内账户，这些开单通常不会出现在该合约的外层交易直连统计中。157 条证明均记 `0x8e3b…fe77`，而履约事件的角色地址有 5 个，最大角色占 98/157。样本开单间隔中位数 4 秒、P90 15 秒。窗口内完整配对 156 单，开单到履约中位数 **4 秒**、P90 **11 秒**，样本最大 191 秒，至少 97 单观测到先认领再履约。32 条 AUSD 输入量约 5.28–14,138.60，中位数约 159.86 AUSD，8 次履约的两个原始数为零，部分仍移动代币。**多个钱包和实际资金腿支撑真实业务活动，自动执行集中于少量运营地址。** 这些数据无法证明用户人数、市场化求解器竞争或链下和跨链交割。 [意图日志分页入口](https://arc.exploreme.pro/api/v1/address/0x03a13352ef67977d1601ec1276e9bc27c0ee7b75/logs?limit=100) · [意图直连交易分页入口](https://arc.exploreme.pro/api/v1/address/0x03a13352ef67977d1601ec1276e9bc27c0ee7b75/txs?limit=100) · [证明日志分页入口](https://arc.exploreme.pro/api/v1/address/0xb7a820d755cb00a38df9cd61e99dda639db89cd8/logs?limit=100) · [履约数值为零仍有 ABTC 转账](https://arc.exploreme.pro/api/v1/txs/0xaaa1…8c44/logs)

### 可行性

- 两地址加五个完整 topic0 足够做流程订阅，按链和意图 ID 关联，按 `(txHash,logIndex)` 去重。该 2,000 块样本按标准 RPC 字段估算约 **651 kB**，末尾 30 块约 **8.8 kB**。索引实际的 100 条意图日志页约 **142–148 kB**，证明页约 **81 kB**。这些是链上样本的大小和序列化估算，生产 RPC 稳定性需用获准端点核验。
- 若定位改为 **Wirex 意图处理**，开单 → 钉卡，认领 → 领取任务，处理 → 更新卡片，证明和履约 → 同一次盖章并归档。报告可给出同窗口可配对订单数、开单→履约时长的中位数和 P90。窗口外开单、延迟与未知类型单列。显示原始类型码或经证实的具体业务类型。状态完整性、币种和金额要以业务规则或收据为依据。跨链方向、跨链完成率、跨链耗时和“最快跑腿员”暂缺数据依据。
- **摩托快递方案可行。** 直接使用项目已解析的 CCTP 快速通道场景数据，譬如已配对 `MintAndWithdraw` 与 `MessageReceived`、`finalityThresholdExecuted=1000` 的跨链入城事件。车型沿用现有桥通行的方向、域和金额，可把其中一部分真实快速车次画成摩托，每笔仍只计一次；车辆表现以链上快档为依据。现有主网 fixture 的交易 [`0xcb23…f368`](https://explorer.arc.io/tx/0xcb23…f368) 回放为 Ethereum → Arc，347.281082 USDC，快档 1000。15 个可生成车辆的 fixture 样本里有 1 个快档，fixture 按事件类别抽样，不能用于估计实际摩托频率。该方案复用现有数据，无需新增链上查询。 [Circle CCTP](https://www.circle.com/cross-chain-transfer-protocol) · [跨链桥规格](../../openspec/specs/venue-bridge/spec.md:18) · [桥主网回放数据](../../tests/fixtures/city/bridge.json)

### 证据清单

- Sourcify 精确匹配的是透明代理，当前逻辑由独立索引的代理目标与运行时代码交叉核对。证明模块依据部署和业务收据。代理、实现、部署交易和四阶段收据见上文。
- 完整事件哈希由 12 月 4 日保存的签名库数据复算后与收据匹配。14 笔早期样本同时复核了哈希、日志地址、topics 和原始 data 的已有前缀。追加的主网收据校验了代币与类型差异。 签名库原始摘录（本机临时文件，未入库） · 收据解码（本机临时文件，未入库） · 近期分布（本机临时文件，未入库）

## 建议

先把邮局做成 Wirex 支付流水场景，优先发布币种占比、收发次数和新增账户。跨链桥可以从现有 CCTP 快档增加摩托车型。跑腿码头如继续独立建设，采用意图认领、处理、证明和履约的场景，其跨链版本要等到验证出的跨链类别、目标链与对应交易都能配对后再考虑。

复核执行了离线签名及收据比对、2,000 块分布计算和现有桥相关测试，**17 项测试全部通过**。指定主网 JSON-RPC 尝试 1 次，在 DNS 阶段失败。独立浏览器的数据 API 调用 66 次，最小起始间隔为 1,550 毫秒。其收据日志和交易元信息用于真实交易对账与样本分布复核。实际 `eth_getLogs` 性能仍待验证。 RPC 请求记录（本机临时文件，未入库） · 公开接口记录（本机临时文件，未入库）
