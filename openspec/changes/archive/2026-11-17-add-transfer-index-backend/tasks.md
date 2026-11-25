## 1. 后端

- [x] 1.1 新建 `server/transfers-core.js`：`handleTransfers({ query, ip, env, fetch, now })`，参数校验、上游请求（Arc 主网 Alchemy，参数见 design 第 1 节）、字段精简与金额换算、内存额度（全站/每 IP，UTC 日清零，IP 哈希）、错误码、缓存头、额度头；任何输出不得包含密钥
- [x] 1.2 新建 `api/transfers.js`（Vercel Node 函数）调用 core
- [x] 1.3 `vite.config.js`：开发与预览服务器挂载 `/api/transfers`，用 `loadEnv` 读取 `.env.local`
- [x] 1.4 新建 `tests/transfers-core.test.mjs`：假 fetch 覆盖参数校验、精简字段、原生 18 位换算、id 规则、游标透传、全站与 IP 超限、跨日清零、上游 429/错误、未配置密钥、缓存头、响应与错误中无密钥

## 2. 前端数据源

- [x] 2.1 新建 `src/chain/index-source.js`：与 scan.js 相同的句柄接口，两个方向交替翻页、串行间隔 200ms、20 页确认、200 页上限、done 判定、估算时间、`state().source/quota`
- [x] 2.2 降级：首页失败整体改用 RPC 扫描器；中途失败或达上限时 RPC 扫描器从未完成方向的最浅边界区块（含）继续（scan.js 支持 `startFrom` 和 `accept`），已读结果保留
- [x] 2.3 `scan.js` 日志地址改为 `0xffff…fffe`，`parse.js` 支持按小数位换算到 6 位；更新 `tests/scan.test.mjs`、`tests/parse.test.mjs`
- [x] 2.4 新建 `tests/index-source.test.mjs`：首屏 2 个请求即出图、翻页与 done、20 页确认、200 页上限后降级、首页 429/503 降级、中途降级不重复、暂停零请求

## 3. 面板与实时追加

- [x] 3.1 `src/ui/lookup.js`：创建"索引优先、RPC 后备"的数据源；进度区显示数据源与额度；确认文案按数据源区分；降级提示
- [x] 3.2 实时追加：`main.js` 把 `transfers` 事件交给 lookup，`handle.append(events)` 去重并入，最近转账高亮 3 秒；空档时 RPC 补齐
- [x] 3.3 `src/i18n.js` 中英文案；`hud.css` 必要样式；更新 `tests/lookup.test.mjs`

## 4. 文档、验证与收尾

- [x] 4.1 README 与 HANDOFF-PROMPT.md：更新"只读公开 RPC"为新的数据来源说明，说明 `0xfffe` 用于查地址（比赛仍读 `0x3600`）、后端与额度、本地 `.env.local`、部署需配置 `ALCHEMY_API_KEY`
- [x] 4.2 e2e 1d：通过本地预览服务器的 `/api/transfers` 查询，第一屏 2 个后端请求且无 `eth_getLogs`；普通地址读完显示完成；用路由拦截模拟 429 验证降级到 RPC；实时追加用 `__debug.inject` 经过 `picked` 通道验证（与 `transfers` 共用 xkey 去重）；`dist/` 不含密钥
- [x] 4.3 `npm test`、`npm run e2e` 全部通过；记录体积变化——npm test 150/150、npm run e2e 全部通过；主包 673.6KB → 685.5KB（gzip 190.3KB → 194.4KB），无新依赖；dist 与源码、日志均不含密钥。验收修复：深链时链头未知导致时间范围两端都等于当前时间，改为补读一次 eth_blockNumber 并加测试


### 本轮实现说明（第 1、2 组）

- 后端测试全部使用假密钥、注入的假 fetch；未读取真实密钥。开发和预览在启动钩子中通过 `loadEnv` 加载服务端白名单变量，构建不执行这些钩子。
- 句柄额外支持 `append(events)`；RPC `start` 支持 `startFrom` 和共享 `accumulator`。缓存重开先刷新两个方向，再接回旧游标。
- 上轮边界风险**已按 xkey 规则修复**：方向独立 edge/done 与边界多重集合；从最浅未完成边界（含）续扫，accept 按方向过滤，自转账及缓存重开按已累计 xkey 次数抵消。刷新未接回旧首页时使用本轮新边界，避免负无穷起点及新旧链头空档遗漏。

### 本轮实现说明（A、3.1–3.3、4.1–4.2）

- main 创建索引源，以现有 scanner 为后备并共用队列；lookup 显示来源、额度、确认、完成及降级文案，估算日期标“约”。调试字段包含 source/quota/pages/fallbackReason。
- transfers/picked 都转给当前打开的面板，近期 xkey 多重集合最多 5,000 项，按区块淘汰。同批真实同键多笔保留次数，picked 子集/重放不重复；追加先于索引或空档补齐到达时同样抵消。空档超过 30 块用系统日志补齐；列表高亮 3 秒，减少动态效果仅改背景，图/汇总保持 1.5 秒节流。
- README、HANDOFF 已说明公开链上数据来源、0xfffe/0x3600 分工、本地及 Vercel 服务端环境变量和额度限制；依赖未修改。
- 验证：`npm test` **149/149 通过**；`npm run build` 通过；`node --check tests/e2e.mjs` 及修改的前端 JS 语法检查通过；`openspec validate add-transfer-index-backend --strict` 通过。主 JS 685.42 kB（gzip 194.40 kB），CSS 20.67 kB（gzip 5.28 kB）。
- 4.2 勾选表示 e2e 用例更新完成。**4.3 保持未勾选**：本轮未执行需要真实主网/Alchemy 环境的完整 e2e，也未执行真实密钥的 dist includes 断言。验收方运行 `npm run e2e` 时，该断言仅在进程内比较，不打印密钥；本轮未读取、打印或复制真实密钥，单测只使用假 key。
