## Context
- 收据已经在 `src/chain/receipt.js` 里按需读取，但只留下了手续费。
- 已登记的合约和事件分散在 `src/city/registry.js`（USDC、EURC、FxEscrow、CCTP、Gateway、Wirex 邮局）、`src/venue/venue-tokens.js`（cirBTC、WETH）、`src/venue/bazaar/filters.js`（V3/V4 Swap、V4 PoolManager）、`src/venue/keys/filters.js`（Approval、Permit2）、`src/venue/apartments/filters.js`（EntryPoint 事件）、`src/venue/gold/filters.js`（cirBTC 池子）以及 x402 的 AuthorizationUsed。

## Goals / Non-Goals
- 目标：让用户看懂一笔交易的全部链上动作，以及它在城里对应的场所。
- 非目标：不解 calldata 和内部调用（trace），不追溯其他交易，不做地址画像，不存储。

## Decisions
### D1 收据缓存
`getReceipt(net, hash)` 返回 Promise<receipt>，按 `net.key + hash` 缓存，最多 200 笔，满了删最早的一笔；失败不缓存。`getFee` 改为基于 `getReceipt`，返回值不变。单次响应上限 200 KB（rpc 的 maxBytes 参数），超出时报“交易过大，请在浏览器查看”。

### D2 解码规则（按 address + topic0 匹配，顺序 = logIndex）
| 识别条件 | 步骤 | 场所 |
|---|---|---|
| 已知代币 Transfer，from=0 | 铸造 X 代币 → to | 造币厂（USDC/EURC）/ 金店（cirBTC）|
| 已知代币 Transfer，to=0 | 销毁 X 代币 ← from | 同上 |
| 已知代币 Transfer | 转账 X 代币 from → to | 体育场（USDC）、其余代币不归场所 |
| 未知合约 Transfer（3 个 topic、32 字节 data）| 转账 原始数量（未知代币 0x…）| — |
| CCTP DepositForBurn / MintAndWithdraw / MessageReceived / MessageSent，Gateway 事件 | 跨链出城 / 入城（能解出域名时写目的地或来源链）| 跨链桥 |
| FxEscrow 事件 | 汇兑所的成交或交割步骤 | 汇兑所 |
| V3/V4 Swap | 在池子兑换（币对已知时写成交价方向）| 夜市；cirBTC 池子归金店 |
| Approval / Permit2 Approval | 授权 | 钥匙铺 |
| EntryPoint UserOperationEvent / AccountDeployed | 智能账户操作（成功/失败、是否代缴）/ 新开户 | 公寓楼 |
| AuthorizationUsed | 授权代付（EIP-3009）| 售货机 |
| Wirex 合约事件 | 邮局事件 | 邮局 |
| 其他 | 不解释，按合约归并为“未识别事件 ×N · 0x12…34” | — |

- 原生 USDC 日志（USDC_NATIVE_LOG）跳过，避免和 ERC-20 Transfer 重复。
- EntryPoint 的 BeforeExecution 只是执行开始的标记，并入智能账户操作，不单列。
- 途经场所：按首次出现去重；有跨链入城时跨链桥排第一（收据里铸造日志在前，但资金先过桥）；普通 USDC 转账只在没有其他场所时才算体育场。
- 解码复用各场所已有的 parse 函数（parseSwap、parseApartment 等），不复制解析逻辑；做不到时在 anatomy.js 里写最小解析，并在测试里用真实收据样本覆盖。
- 步骤最多列 40 条，超出时显示“另有 N 个事件未列出”。

### D3 摘要
场所按首次出现排序、去重；摘要文本由 i18n 模板拼成，地址和数值单独作为节点。手续费 = gasUsed × effectiveGasPrice / 1e18（USDC）。

### D4 展示
- 球场：`card.js` 在 dl 之后追加 `<details>` 标题“整笔交易”，默认收起；收据到了就填内容。
- 场所：`describeDetailCard` 末尾追加 `<details>`，展开时调用 `getReceipt`，期间显示“读取中…”，失败显示重试按钮。
- 场所名按钮调用场所跳转（`ctx.go('map', { focus })`，或者现有 router 的同类入口）；在体育场里则回到城市并聚焦。

## Risks / Trade-offs
- 大批量交易（如 Gateway BatchProcessed）的收据可能很大，用 200 KB 上限和 40 步截断控制。
- 未知合约的事件只计数，避免误导。
