# transfer-index Specification

## Purpose
本站唯一的后端：一个无状态的 Vercel 函数 `/api/transfers`，代理 Alchemy 按地址分页查询 Arc 主网 USDC 转账（含原生转账），保管密钥、精简字段、按日限额，不存任何链上数据。
## Requirements
### Requirement: 转账查询接口
系统 SHALL 提供只读后端接口 `GET /api/transfers?addr=&dir=out|in&cursor=&net=mainnet`，调用 Alchemy `alchemy_getAssetTransfers` 查询该地址在 Arc 主网上的 USDC 转账：ERC-20 只取合约 `0x3600…0000`，另含原生和内部转账，排除 0 值，从新到旧，每页最多 1,000 笔。接口 MUST 只返回 `id`、`hash`、`block`、`from`、`to`、`amountRaw`（6 位小数整数字符串）、`kind`（`erc20`|`native`）和下一页游标，MUST NOT 返回标签、元数据或任何身份信息。

#### Scenario: 第一页
- **WHEN** 前端请求 `?addr=<合法地址>&dir=out`
- **THEN** 返回该地址最新的最多 1,000 笔转出记录（含原生转账）和下一页游标

#### Scenario: 非法参数
- **WHEN** `addr` 不是 40 位十六进制地址、是零地址、`dir` 不是 out/in、`cursor` 超过 512 字符或 `net` 不是 mainnet
- **THEN** 返回 400，不调用上游

### Requirement: 密钥保管
Alchemy 密钥 SHALL 只存在于服务端环境变量 `ALCHEMY_API_KEY`（本地为 `.env.local`）。密钥 MUST NOT 出现在前端打包产物、响应体、响应头、日志或错误信息中；`.env*` MUST 被 git 和 Vercel 上传忽略。未配置密钥时接口返回 503 `{ error: 'disabled' }`。

#### Scenario: 打包产物不含密钥
- **WHEN** 执行 `npm run build`
- **THEN** `dist/` 中任何文件都不包含密钥字符串

### Requirement: 每日额度
系统 SHALL 用函数内存计数实施每日额度：全站每日调用上限（默认 7,000）和每个 IP 每日上限（默认 300），按 UTC 日期清零；IP 只以哈希形式计数，MUST NOT 持久化。超限返回 429 `{ error: 'quota', scope }`；上游限流或额度耗尽返回 503 `{ error: 'upstream' }`。每个成功响应带当前额度信息，供调用方读取，页面可通过调试接口查看。系统 MUST NOT 引入数据库或持久化存储。

#### Scenario: 单 IP 超限
- **WHEN** 同一 IP 当天第 301 次请求
- **THEN** 返回 429，`scope` 为 `ip`，不调用上游

#### Scenario: 跨日
- **WHEN** UTC 日期变化后的第一次请求
- **THEN** 全站和 IP 计数从 0 开始

### Requirement: 短期缓存
带游标的响应 SHALL 设置 `Cache-Control: public, s-maxage=300`，首页设置 `s-maxage=15`，错误响应不缓存。缓存只发生在 CDN，不写入任何自有存储。

#### Scenario: 翻页缓存
- **WHEN** 同一地址、方向和游标在 5 分钟内被再次请求
- **THEN** 可由 CDN 直接返回，不消耗额度

### Requirement: 本地开发一致
本地开发和预览服务器 SHALL 挂载与线上相同的处理逻辑，读取 `.env.local` 中的密钥，使 `npm run dev`、`npm run preview` 和 e2e 都能调用 `/api/transfers`。

#### Scenario: 本地查询
- **WHEN** 本地开发时打开 `?addr=<地址>`
- **THEN** 查地址面板通过本地 `/api/transfers` 读取数据

