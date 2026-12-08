## 1. 数据层
- [x] 1.1 receipt.js：getReceipt + 200 笔 FIFO 缓存 + 200 KB 上限，getFee 改用它
- [x] 1.2 anatomy.js：decodeReceipt（D2 规则）与 summarize（D3）
- [x] 1.3 用 3–5 笔真实主网收据作为测试样本（跨链、汇兑、Swap、UserOp、x402 各一）存进 tests/fixtures，单元测试覆盖

## 2. 展示
- [x] 2.1 球场 card.js 的“整笔交易”区块
- [x] 2.2 场所 detail-card.js 的“整笔交易”区块（展开才读，重试）
- [x] 2.3 场所名点击跳转并聚焦
- [x] 2.4 中英文案

## 3. 验收
- [x] 3.1 单元测试全部通过
- [x] 3.2 主网短时实测：球场和两个场所各开 1–2 笔，记录请求数，截图
