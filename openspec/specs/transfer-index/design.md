# transfer-index 技术设计

来源变更：`openspec/changes/archive/2026-11-17-add-transfer-index-backend/`

## 选型依据（2026-11-17 实测）
- Arc 官方文档列出的 Alchemy，`alchemy_getAssetTransfers` 在 Arc 主网可用。参数 `category: ['erc20','external','internal']`、`contractAddresses: ['0x3600…']`、`excludeZeroValue: true`，与 explorer.arc.io 的 USDC 转账逐笔一致（抽查 38/51/300 笔）。每页最多 1,000 笔，约 0.8 秒；Arc 上不支持 `withMetadata`，所以没有区块时间。
- 免费档每月 3,000 万 CU，本接口每次 120 CU；用完即停，不绑卡不会扣费，因此不引入数据库做精确计数。
- 其他候选：explorer.arc.io 的 Blockscout v2 接口无需密钥、允许跨域，但每页只有 50 笔、限流规则未公开；Envio HyperSync 免费档没有明确额度；Blockscout Pro、QuickNode 额度小或需付费。

## 结构
- `server/transfers-core.js`：`handleTransfers({ query, ip, env, fetch, now, method, quota })`，与平台无关；包含参数校验、上游请求（15 秒超时）、精简与换算（`amountRaw` 统一为 6 位小数，原生 18 位截断）、内存额度（UTC 日清零，IP 存 sha256 前 16 位）、缓存头、`x-index-quota`。
- `api/transfers.js`：Vercel Node 函数适配层。
- `vite.config.js`：`configureServer` 和 `configurePreviewServer` 挂载同一个 core，用 `loadEnv` 读取 `.env.local`。
- 环境变量：`ALCHEMY_API_KEY`（必需），`INDEX_DAILY_CALLS`（默认 7000），`INDEX_IP_DAILY_CALLS`（默认 300）。`.env*` 已加入 `.gitignore` 和 `.vercelignore`。

## 错误码
400 参数错误；405 非 GET；429 `{error:'quota',scope:'global'|'ip'}`；503 `{error:'upstream'}` 或 `{error:'disabled'}`（未配置密钥）。前端遇到 429 或 503 时降级到公共 RPC 扫描。
