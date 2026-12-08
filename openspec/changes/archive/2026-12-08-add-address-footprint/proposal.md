# Change: 地址的城市足迹

## Why
现在查地址面板只按“传球”视角列 USDC 往来，看不出这个地址在城里去过哪些场所。12-08 用城市总线在主网实测 4 分钟：同一地址几分钟内跨多个场所的情况很少，所以把原定的“资金在城里的路线”并进这一项，改成按地址回看。这样数据更充足（地址的整段 USDC 历史），而且不新增请求。

## What Changes
- 新增纯函数 `src/city/footprint.js`：把查地址累计器已有的对手方（`counterparties`，含转入转出笔数和金额、首末区块）按已登记合约归到场所：
  - 零地址：转入记为造币厂“铸造到账”，转出记为造币厂“销毁”；
  - CCTP TokenMessengerV2 / MessageTransmitterV2 → 跨链桥；
  - GatewayWallet / GatewayMinter → 金库；
  - FxEscrow → 汇兑所；
  - Uniswap V4 PoolManager → 夜市，cirBTC 池子 → 金店；
  - Wirex 三个合约 → 邮局；
  - 其余对手方都是普通地址之间的转账，记为体育场。
- 查地址面板在摘要下新增“城市足迹”：按场所列出笔数、转入转出金额和最近一次的大致时间，场所名可点，点了回城并聚焦该场所。结果随扫描进度实时更新。
- 注明口径：“只按 USDC 转账对手方识别；售货机、钥匙铺、公寓楼等不经过 USDC 转账的场所不在此列”。

## Capabilities
### Modified Capabilities
- `address-lookup`：新增“城市足迹”。

## Impact
- 代码：新增 `src/city/footprint.js` 与单元测试；修改 `src/ui/lookup.js`、`src/scenes/stadium.js`（把 goToPlace 传给 lookup）、`src/i18n.js`、`src/ui/hud.css`。
- 网络：0 次新增请求，只用查地址已经读到的数据。
