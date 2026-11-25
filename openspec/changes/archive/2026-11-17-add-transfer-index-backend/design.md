## Context

实测（2026-11-17，Arc 主网）：
- Alchemy `alchemy_getAssetTransfers`：`arc-mainnet.g.alchemy.com`，每页最多 1,000 笔，约 0.8 秒；最活跃地址一页约 550 KB。`withMetadata` 在 Arc 上不可用（文档），因此没有区块时间。
- 查询参数 `category: ['erc20','external','internal']` + `contractAddresses: ['0x3600…']` + `excludeZeroValue: true`：三个地址（38/51/300 笔）与 explorer.arc.io 的 USDC 转账逐笔一致（按交易哈希 + 6 位小数金额计）。`contractAddresses` 只约束 erc20，原生转账照常返回；同一交易的 ERC-20 转账不会再以 external 重复出现。
- 公共 RPC 上 `0xffff…fffe` 的 Transfer 日志（18 位小数）与上述结果逐笔一致；`0x3600` 日志只覆盖约 1/3 的交易。
- Alchemy 免费档：每月 3,000 万 CU，本接口每次 120 CU（约 25 万次/月）；用完即停，不绑卡不会扣费。
- 公共 RPC 单线程约 2 次/秒，并发或批量会触发 429。

## Goals / Non-Goals

**Goals:** 密钥不出服务端；普通地址数秒内得到完整历史；数据含原生转账；额度可控；后端无状态、无数据库；索引不可用时功能不中断。

**Non-Goals:** 不存储链上数据，不建自有索引；不在比赛轮询里加入原生转账（单独评估）；不做跨实例精确计数。

## Decisions

### 1. 后端形态
- `server/transfers-core.js` 导出 `handleTransfers({ query, ip, env, fetch, now })` → `{ status, headers, body }`，与平台无关，便于单测。
- `api/transfers.js`：Vercel Node 函数（默认运行时），解析 `req`，取 IP（`x-forwarded-for` 第一个），调用 core。
- `vite.config.js`：开发时 `configureServer` 挂载 `/api/transfers`，用 `loadEnv` 读取 `.env.local`。`vite preview` 同样挂载（`configurePreviewServer`），使 e2e 能走后端。
- 只接受 GET；参数：`addr`（`/^0x[0-9a-fA-F]{40}$/`，拒绝零地址）、`dir`（`out`|`in`）、`cursor`（可选，≤ 512 字符，原样转给 Alchemy 的 `pageKey`）、`net`（只支持 `mainnet`，其他返回 400）。
- 上游请求：`fromBlock: '0x0'`, `toBlock: 'latest'`, `fromAddress`/`toAddress`, `category: ['erc20','external','internal']`, `contractAddresses: [USDC]`, `excludeZeroValue: true`, `maxCount: '0x3e8'`, `order: 'desc'`，超时 15 秒。

### 2. 返回字段（精简）
```
{ items: [{ id, hash, block, from, to, amountRaw, kind }], cursor: string|null, quota: { day, used, limit, ipUsed, ipLimit } }
```
- `amountRaw`：统一为 6 位小数的整数字符串（`rawContract.value` 按 `rawContract.decimal` 截断换算，原生为 18 位）。
- `id`：erc20 用 `${hash}:${logIndex}`（取自 `uniqueId` 的 `:log:N`），原生/内部用 `${hash}:native:${序号}`（取 `uniqueId` 后缀）。
- `kind`：`erc20` | `native`（external 与 internal 都归为 native）。
- 不返回元数据、标签或任何身份信息。

### 3. 额度（无数据库）
- 模块级内存计数：`{ day: 'YYYY-MM-DD'(UTC), total, perIp: Map<ipHash, n> }`，跨日清零；`perIp` 只存 IP 的 SHA-256 前 16 位，最多 5,000 个，超出按最早淘汰。
- 默认上限（环境变量可调）：`INDEX_DAILY_CALLS=7000`（约 84 万 CU，免费档月额度的 84%/30 天）、`INDEX_IP_DAILY_CALLS=300`。
- 超限返回 `429 { error: 'quota', scope: 'global'|'ip' }`；Alchemy 返回 429 或额度错误时返回 `503 { error: 'upstream' }`；参数错误 400；未配置密钥 503 `{ error: 'disabled' }`。
- Vercel 可能有多个实例，计数是"每实例"的，实际上限可能高于设定值；真正的硬上限是 Alchemy 免费档本身。设计上接受这一点。
- 每个响应带 `x-index-quota` 头（剩余百分比），前端显示"今日共享额度剩余 x%"。

### 4. 缓存
- 带 `cursor` 的页内容稳定：`Cache-Control: public, s-maxage=300`；首页 `s-maxage=15`。只是 CDN 的短期缓存，不落盘到我们的任何存储。缓存命中不消耗额度。

### 5. 前端数据源（`src/chain/index-source.js`）
- 与 `scan.js` 相同的句柄接口：`start(addr, { onProgress })` → `{ pause, resume, stop, confirm, toGenesis, state, snapshot }`，lookup 面板不需要知道当前是哪种数据源；`state().source` 为 `index` 或 `rpc`。
- 两个方向各自维护游标，交替请求（每次 1 页，串行，间隔 200ms），结果并入同一个累计器（复用 `accumulate.js`，`amountRaw` 为 BigInt）。
- 第一页（两个方向各 1 页）完成即出图。前 20 页自动读取；之后进入 `confirm`："这个地址很活跃：已读 n 笔，继续读取会使用共享额度"；单次查询最多 200 页，到达后自动转入 RPC 后备继续往前。
- 两个方向都没有下一页 → `done`（已读到首笔转账）。
- 时间：Alchemy 无区块时间，用"已知区块高度 + 实测出块时间"估算并标注"约"；`range.fromTime/toTime` 为估算值。
- 降级：首页请求得到 429/503/网络错误 → 整个查询改用 RPC 扫描器；中途降级 → 按方向保存 `edge[dir]`（该方向已读最旧区块，读完为 `done`）及边界区块的 xkey 多重集合。从未完成方向的最大 edge（最浅区块，含）续扫；尚未读过的方向使用查询链头，链头未知时整体从 RPC 链头扫描。RPC `accept` 对每个相关方向分别判断：done、比 edge 新或在边界集合中成功消耗一次为已覆盖，其余为未覆盖；至少一个方向未覆盖才接受。额外核对已累计的 xkey 次数，避免自转账另一方向或缓存旧轮次已有结果再次累计。刷新时保存旧边界、建立本轮边界，接回旧首页锚点后再恢复旧边界；刷新失败使用本轮边界安全降级。面板提示"索引额度已用完，改用公共 RPC 扫描"。

### 6. RPC 后备读 `0xfffe`
- `scan.js` 的日志地址改为 `0xffff…fffe`，金额按 18 位小数截断为 6 位（`parse.js` 增加 `decimals` 参数）；首次活动二分不变。
- 新增 `startFrom`（可选起始前沿）用于中途降级。

### 7. 实时追加
- `main.js` 把 `bus 'transfers'`（比赛每次轮询读到的全部 ERC-20 转账）转给 lookup；lookup 对当前地址相关的事件调用 `handle.append(events)`，累计器去重后合并，并在"最近转账"中高亮 3 秒。
- 若轮询区块与面板已知最高区块之间有空档，调用一次 RPC 补齐（2 个请求，读 `0xfffe`）。

## Risks / Trade-offs

- [Alchemy 免费额度被耗尽] → 每日上限 + 每 IP 上限 + CDN 缓存；耗尽后自动降级 RPC，功能不中断。
- [内存计数在多实例下不精确] → 接受；硬上限由 Alchemy 免费档保证，不会产生费用。
- [密钥曾出现在对话中] → 建议在 Alchemy 控制台限制只开 Arc Mainnet、设置允许的来源，必要时轮换。
- [索引与 RPC 混合时金额精度] → 统一截断到 6 位小数整数；18 位原生金额小于 1e-6 USDC 的尾数被舍去，界面不显示这一精度。

## Migration Plan

部署前需在 Vercel 项目里配置 `ALCHEMY_API_KEY`（用户确认后执行）。未配置时接口返回 `disabled`，前端自动走 RPC 后备，行为与现在一致（但数据含原生转账）。

### 本轮补充：跨来源去重与实时追加

- 跨来源统一键为 `${hash}|${from}|${to}|${amountRaw}`，`amountRaw` 是 6 位精度整数字符串。索引与系统日志的 id 不可用于跨来源比较；同一交易相同 xkey 的多次出现按多重集合计数。同来源用 id 防止重复页和双方向自转账重复。
- 近期集合记录查询开始链头减 200 之后的索引/扫描条目及后来追加的条目，最多 5,000 项，按区块淘汰。append 遇到已有 xkey 则跳过；先追加后到达的索引/扫描条目通过待匹配多重集合抵消。空档补齐也按 xkey 出现次数核对，并与索引/RPC 共用串行队列。
- main 同时转交 transfers 与 picked，lookup 仅在打开且有句柄时处理。空档超过 30 个区块补齐一次，最近条目高亮 3 秒；减少动态效果时仅变背景色。图和汇总按 1.5 秒节流，数据源、额度和状态即时更新。
