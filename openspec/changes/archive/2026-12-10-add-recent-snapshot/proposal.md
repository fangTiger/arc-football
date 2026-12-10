# Change: 近 10 分钟服务端快照（首屏快速渲染）

## Why
进入地图和场所时，很多读数要等浏览器自己回填或抽样，首屏显示“等待首次抽样”“统计中”或空场景。用户要求页面更快出内容：服务端提供一份共享的近期快照，量大的场所只取最近若干条即可，窗口定为 10 分钟，不追求完整与“今日”统计。调研见 docs/plans/2026-12-10-recent-snapshot-research.md。

## What Changes
- 新增只读接口 `GET /api/recent?map` 与 `GET /api/recent?venue=<id>`（白名单场所）。服务端从链头向前读取，目标窗口 10 分钟，每个场所按 80 条事件、约 150 KB 上游响应和最多 3 次日志请求封顶，先到为止；响应如实给出实际覆盖的区块与分钟数。
- 地图并行生成各场所近期计数与覆盖分钟数（目标 ≤10 KB gzip），约 4 秒截止并标出未完成场所，后台继续填充实例缓存；场所接口返回与浏览器回填同形的最近事件，供进场时直接回放。
- 缓存：CDN `s-maxage=120, stale-while-revalidate=180`，实例内存单飞与最后成功快照；不引入任何持久存储。上游用官方公共 RPC，限并发、遇 429 熔断并沿用旧快照。
- 地图：单项覆盖达到 1 分钟后把“等待首次抽样”替换为“近 N 分钟 X 笔”（N 为向下取整的实际覆盖分钟数），失败、超龄或无覆盖时保持原文案；单次等待上限约 1.8 秒，超时或缺项时约 20 秒后静默重取一次。
- 场所：进场先取快照静默回放，再由浏览器直连补读快照末块到当前链头的间隙，之后照旧实时轮询；快照失败或超过约 1.8 秒未返回则走原回填。
- 第一阶段场所明细覆盖发射台、跨链桥、邮局、码头、交易所；其余场所后续接入。

## Impact
- Affected specs: city-map, venue-kit, rpc-endpoints
- Affected code: 新增 api/recent.js、server/recent-core.js、src/chain/recent-snapshot.js；vite.config.js；src/scenes/city.js、src/world/readouts.js、src/world/labels.js、src/venue/define.js；发射台、跨链桥、邮局、码头、交易所的数据源配置抽出纯函数
