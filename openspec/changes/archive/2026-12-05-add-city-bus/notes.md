# add-city-bus 验收记录（2026-12-05）

主网测试只用小数据量：只读公共 RPC，不发交易；e2e 用轻量模式，观察 3 分钟。

## 5.1 测试

- `npm test`：235 项全部通过（变更前基线 187 项），日志 `log/test_city-bus-B_2026-12-05.log`。
- `E2E_LIGHT=1 npm run e2e`：全部通过，日志 `log/e2e_city-bus_light_2026-12-05.log`。
  - 主网首 30 秒轮询请求 18 次，平均每 3 秒 1.8 次（上限 2）。
  - 城市总线平均每轮响应约 1,970 字节（上限 4,096）。
  - 30 秒内读到 34 笔 USDC 转账；详情卡手续费读取正常（已走令牌桶）。
  - emptyFeed 路由下的进球、庆祝、中圈开球用例通过。
  - 整个 e2e 里页面发往主网 RPC 的流量共 43 次请求、46.0 KB。
  - 轻量模式跳过了 1d 查地址和 1e 终场战报两段：它们会大范围读取主网历史，而且这次改动没有碰地址扫描（`scan.js`、`rpc-queue.js`、`index-source.js`）。

## 5.2 观察 3 分钟

脚本 `tools/observe-city.mjs`，日志 `log/observe-city_2026-12-05.log`。

| 项 | 结果 |
|---|---|
| 请求 | 89 次（`eth_blockNumber` 45 次 + `eth_getLogs` 44 次），共 130.1 KB |
| 平均每轮响应 | 2.9–3.6 KB，单轮最大 8.7 KB |
| 降级 | 未出现，等级始终为 0，间隔 2.99–3.19 秒（含 ±300 ms 抖动） |
| 跳过区块 / 跳过轮询 / 页面错误 | 0 / 0 / 0 |
| 球场 | 读到 174 笔转账，上场 106 笔 |
| 丢弃 | unknown 0、invalid 0、zero 0 |

3 分钟累计计数：

- `usdc.transfer` 174、`usdc.mint` 2、`usdc.burn` 3、`usdc.auth` 5、`eurc.transfer` 6
- `fx.step2` 4、`fx.step3` 4、`fx.step4` 4、`fx.step5` 4
- 复合事件：`fx.settle` 4、`x402` 5、`mint` 2、`burn` 3

**真实 `fx.settle` 汇率**：观察期内出现 4 笔：
- 成交 #7552：753.831269 USDC / 696.47 EURC = **1.08236**
- 成交 #7553：412.458735 USDC / 381.07 EURC = **1.08237**

这与样本 `tests/fixtures/city/fx-settle.json` 的 1.082360 一致。

## 观察到、留给后续的事项

- **`fx.step1`（TradeRecorded）3 分钟内一次也没出现**，step2–5 各 4 次。可能 TradeRecorded 不由 FxEscrow 发出，或者事件签名与链上不符。这不影响本期：`fx.settle` 按资金流判定，汇率正确。第 3 期之前，用 `spike-verify-onchain-semantics` 一并核实（对应设计文档风险 R2）。
- **轮询节奏**：由 `setInterval` 改为 `setTimeout` 链后，两轮的间隔从“固定 3 秒”变为“上一轮结束后再等 3 秒 ±0.3 秒”，实测请求数略低于旧实现。
- **大额转账（whale）**：观察期内没有出现 ≥10 万的转账，三档阈值靠单测覆盖。

## 5.3 代码自查

- 没有私钥或 API key：`registry.js` 里的 64 位十六进制都是公开事件签名的 topic0。
- 不读取 `0xffff…fffe`：过滤条件里没有它，`classify` 遇到它按 unknown 丢弃，有单测覆盖。
- 不往 innerHTML 写链上数据：新代码没有 innerHTML，`main.js` 里已有的两处只写静态图标。
- `package.json` 没有新增依赖。
- 新增代码的注释和日志都用中文。
