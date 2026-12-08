# address-lookup 技术设计

- `chain/history.js`：`createHistory({ net, rpc, getHead, sleep, now })`，返回 `lookup(addr)`、`extend(addr)`、`fetchSegment(addr, from, to)`。依赖都可以注入，单元测试不联网。
  - 每段查两次 `eth_getLogs`，条件是 `address = USDC` 加 `topics=[TRANSFER, pad(addr)]` / `[TRANSFER, null, pad(addr)]`，两次之间间隔 300ms。
  - 区块范围是 `[head-9999, head]`，`head` 优先用比赛轮询已经拿到的高度，拿不到才补发一次 `eth_blockNumber`。主网 2026-11-16 实测单次上限就是 10,000 个区块，超过会报 `-32012`。
  - 遇到 `-32005` 限流，退避 2 秒重试一次；遇到 `-32012` 或超时，把区间二分，最多 2 层。`rpc.js` 抛出的 Error 带 `code` 字段，用来区分这些情况。
  - 用 Promise 链做串行队列，同一时刻只有一个查询；某个查询失败也会释放队列。
  - 两级缓存，都是 TTL 60 秒、最多 20 条、按最近使用淘汰：按"网络 + 地址 + 区间"缓存单段结果；按地址缓存累积状态，给 `extend` 往前查用。
  - 结果去重后按区块倒序排列，最多保留 5,000 条，超过时带上 `truncated` 标记。`extend` 最多累积 6 段。
- `match/rules.js`：`roleOf(idx)` 返回语言无关的位置键（gk/df/mf/fw），`roleShort(idx)` 返回 GK、DF1…FW10 这样的缩写，界面文字由 i18n 翻译。
- `ui/lookup.js`：`createLookup({ net, history, getRegistry, getBlockSeconds, onOpenTx })`。
  - 每次查询带一个 `revision` 号；面板关闭或开始新查询后，旧查询的响应直接丢弃。
  - "约 X 分钟"按实测出块时间换算；拿不到时，主网按 0.5 秒、测试网按 0.71 秒兜底。
  - 本页上场记录从 `main.js` 的 `registry` 里筛，不发请求。
  - 打开、关闭、以它为中心时，用 `history.replaceState` 同步网址里的 `addr` 参数。
  - 所有链上内容都用 `textContent` 写入；链接只在地址或哈希通过 HEX40/HEX64 校验后才设置 `href`。
- 入口：工具栏 `#lookupBtn`、快捷键 `/`、`?addr=`（等第一帧渲染、轮询启动之后才打开）、详情卡的 `[data-lookup]` 按钮。Esc 统一由 `main.js` 分派：先关详情卡，再关面板。
- 调试接口：`window.__debug.lookup()` 返回 `{ open, addr, status, layout, nodes, edges, segments, truncated }`，`window.__debug.openLookup(addr)` 直接打开面板，供 e2e 使用。

## 渐进全量扫描（2026-11-17，progressive-history-scan）
取代原来的"最多 6 段、5,000 条"窗口。详见 `openspec/changes/archive/2026-11-17-progressive-history-scan/design.md`。
- `src/chain/scan.js`：`createScanner({ net, rpc, getHead, getBlockSeconds, sleep, now, queue })`，`start(addr, { onProgress })` 返回 `{ pause, resume, stop, confirm, toGenesis, state, snapshot }`。状态：first → bound → scanning → done（每批之间可进入 confirm），另有 paused / error / stopped。内存 LRU 保留 5 个地址，重开先补扫新区块再从断点继续。
- 首次活动：在第 1 段之前以 10,000 区块为粒度二分，探测 `eth_getTransactionCount` 和 `eth_getBalance`（任一 > 0 即已活动），实测约 26 个请求、6–9 秒。
- 限速：严格串行（实测并发和 JSON-RPC 批量都会触发限流，单线程约 2 次/秒），间隔 150ms 起；`retryable()` 把 -32005、-32603、-32014、HTTP 5xx、网络中断、状态探测超时视为临时错误，按 2/4/8…30 秒退避重试，连续 5 次失败进入 error；只有 -32005 会把间隔翻倍。`-32012` 和 getLogs 超时由 `readHistoryLogs` 二分区间。
- `src/chain/rpc.js`：公共 RPC 限流返回 HTTP 429 + JSON 错误体，先解析 JSON 错误码，429 无正文时也补 `code: -32005`；可选 `onBytes` 统计响应字节。
- `src/chain/rpc-queue.js`：地址读取共用的串行队列，邻居展开优先于下一个扫描请求；不接管比赛轮询。
- `src/graph/accumulate.js`：按对手方累计（整数微单位）、全局和每对手方最新 20 条样本，只保留最近两段的 id 去重。
- RPC 分批：本批下载超过 5 MB 或扫描耗时超过 60 秒时，若尚未到终点，在当前段结束后等待用户点击“加载更早”，下一批重新计量。累计达到 50,000 笔时结束并标记 `limited`，重开只补新区块。
- 自动暂停：关闭面板、页面隐藏、TV 模式；只自动恢复自动暂停的扫描。

## 索引优先与跨来源去重（2026-11-17，add-transfer-index-backend）
- `src/chain/index-source.js`：`createIndexSource({ fetchPage, rpc, getHead, getBlockSeconds, fallback, sleep, now })`，句柄接口与 scan.js 相同，另有 `append(events)`；`state()` 多出 `source`（index/rpc）、`quota`、`pages`、`fallbackReason`。
- 转出、转入两个方向交替翻页，间隔 200ms。每批 5 页，首批自动读取，之后每次点击“加载更早”放行一批。两个方向都没有下一页时完成。单次查询最多 50 页，达到页数或累计 50,000 笔上限时结束并标记 `limited`，保持索引数据源。重开时先补新页，接回旧游标后恢复批次状态。
- 时间：索引结果没有区块时间，用"链头 + 实测出块时间"估算；深链打开时比赛轮询可能还没拿到链头，此时补读一次 `eth_blockNumber`。
- 降级：首页就失败时整个查询交给 RPC 扫描器。中途降级时，RPC 从未读完方向里最浅的 edge（含该区块）开始往前扫，用 accept 过滤：`block > edge[d]` 视为已覆盖；`block === edge[d]` 时用边界区块的 xkey 多重集合抵消；更旧的区块接受。
- 跨来源去重键 `xkey = hash|from|to|amountRaw(6 位)`，按多重集合计数，因为 Alchemy 和 RPC(0xfffe) 的 id 规则不同。实时追加和空档补齐也用 xkey 去重，近期集合最多 5,000 条，按区块淘汰。
- RPC 后备读取 `0xffff…fffe` 的 Transfer 日志（18 位小数，换算为 6 位），实测与 Alchemy 逐笔一致；比赛轮询仍读 `0x3600`。

## 明细表与展开视图（2026-11-17，lookup-details-and-expand）
- 累计器额外保留精简明细，最多 `LEDGER_MAX = 50000` 笔，按区块从新到旧有序插入，超出时丢最旧并记录 `ledgerDropped`；`ledger(query)` 只返回一页和总数，`snapshot()` 不复制明细。
- `src/ui/ledger.js`：`filterRows`、`sortRows`、`pageRows`、`toCsv` 纯函数，加上 `createLedger` 渲染（排序表头、方向分段按钮、对手方筛选标签、每页 50 行、整行键盘可达）。CSV 带 UTF-8 BOM，导出当前筛选结果的全部行，在本地生成。
- 详情卡 `card.open(ev, { source: 'lookup', center })`：显示类型、方向、约估时间和按地址规则得出的动作；不移动比赛镜头，层级高于展开面板。
- 展开视图：`#lookup.expanded` 双栏布局（左侧网络图，右侧进度、汇总、明细），网址带 `view=full` 时可直接以展开视图打开；Esc 依次关闭战报、详情卡，再收起展开视图，最后关闭面板；≤ 640px 时不提供展开。
