## Why

查地址目前只能用公共 RPC 按 1 万个区块一段段扫，普通地址也要几十到几百个请求；而且只读 `0x3600` 的 ERC-20 日志，漏掉了原生 USDC 转账（实测约占交易数的 2/3）。调研和实测（2026-11-17）表明：Arc 官方文档列出的 Alchemy Transfers API 可以按地址直接分页查询，每页 1,000 笔，结果与官方浏览器 explorer.arc.io 逐笔一致，包含原生转账。用户同意加一个简单后端来保管密钥，并在界面上设每日额度，不存链上数据。

## What Changes

- 新增 **Vercel 函数 `/api/transfers`**：按地址、方向（转出/转入）、游标分页，调用 Alchemy `alchemy_getAssetTransfers`（Arc 主网，ERC-20 只取 USDC `0x3600`，另含原生和内部转账，排除 0 值，从新到旧，每页 1,000 笔），只返回精简字段。密钥只在服务端环境变量 `ALCHEMY_API_KEY` 中。
- **每日额度**：全站每日调用上限、每 IP 每日上限，用函数内存计数（尽力而为，不引入数据库）；Alchemy 免费档本身有月度硬上限且不会扣费。额度用完或上游出错时返回明确的错误码，前端自动切换后备数据源。
- **查地址的数据源改为"索引优先"**：先用 `/api/transfers` 从新到旧翻页，边查边画；单次查询前 20 页自动读取，之后需确认，单次最多 200 页（20 万笔）。超过上限、额度用完或后端不可用时，自动改用现有的 RPC 分段扫描，并从已读到的最旧区块继续往前。
- **RPC 后备改读 `0xffff…fffe`**：实测这个系统地址的 Transfer 日志（18 位小数）与 Alchemy、浏览器结果逐笔一致，包含 ERC-20 与原生转账；换算为 6 位小数后进入同一累计器。比赛轮询保持读 `0x3600` 不变。
- **实时追加**：面板打开期间，把比赛轮询读到的、涉及该地址的转账直接并入累计结果，零额外请求；轮询断档超过 30 个区块时用 RPC 补齐。（比赛轮询只含 ERC-20，原生转账在下次刷新时由索引补上。）
- 本地开发：Vite 开发服务器挂载同一个处理函数，`npm run dev` 即可调试，无需 Vercel CLI。
- **BREAKING（项目规则）**：数据不再只来自公共 RPC；README 与 HANDOFF 的"只读公开 RPC"改为"只读公开链上数据（公共 RPC + 经本站后端代理的 Alchemy 只读查询），不连钱包、不签名、不存链上数据"。

## Capabilities

### New Capabilities
- `transfer-index`：后端转账查询接口、参数校验、上游调用、字段精简、每日额度、错误码、缓存与密钥保管

### Modified Capabilities
- `address-lookup`：渐进全量扫描（数据源顺序：索引优先、RPC 后备）、限流与大结果处理（索引的确认门槛和单次上限）、新增实时追加

## Impact

- 新增：`api/transfers.js`（Vercel Node 函数）、`server/transfers-core.js`（与平台无关的处理逻辑，供函数和 Vite 中间件复用）、`src/chain/index-source.js`（前端索引数据源）
- 修改：`src/ui/lookup.js`、`src/chain/scan.js`（后备读 `0xfffe` 与起始区块）、`src/chain/parse.js`（18 位小数换算）、`src/main.js`（实时追加）、`vite.config.js`（开发中间件）、`src/config.js`、`src/i18n.js`、README、HANDOFF-PROMPT.md
- 配置：`.env.local`（本地密钥，已忽略）、Vercel 项目环境变量（部署时由用户确认后配置）
- 测试：`tests/transfers-core.test.mjs`、`tests/index-source.test.mjs`，更新 scan、lookup 测试与 e2e 1d
