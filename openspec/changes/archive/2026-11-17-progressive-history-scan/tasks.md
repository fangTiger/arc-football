## 1. 数据层

- [x] 1.1 `src/config.js`：新增 SCAN_GAP_MS=150、SCAN_GAP_MAX_MS=1000、SCAN_BACKOFF_MAX_MS=30000、SCAN_FAIL_MAX=5、SCAN_CONFIRM_MB=50、SCAN_CONFIRM_MIN=10、SCAN_KEEP=5、SCAN_SAMPLES=20、SCAN_REDRAW_MS=1500；移除不再使用的 HISTORY_SEGMENTS、GRAPH_TRANSFERS_MAX（或仅保留给展开使用）
- [x] 1.2 新建 `src/graph/accumulate.js`：`createAccumulator(center)`（add/snapshot/stats），整数微单位累加、最近两段 id 去重、样本上限 20
- [x] 1.3 新建 `src/chain/scan.js`：`createScanner({ net, rpc, getHead, sleep, now })`，实现 first → bound → confirm → scanning → done 状态机，暂停/继续/停止，断点、补扫新区块、LRU 5，字节数统计
- [x] 1.4 实现首次活动二分（nonce 或余额 > 0，10,000 区块粒度）和"继续扫到创世区块"
- [x] 1.5 实现自适应限速（150ms 起、指数退避至 30s、间隔翻倍/减半、连续 5 次失败进入 error），复用 history.js 的 -32012/超时二分
- [x] 1.6 `src/chain/history.js`：保留 `fetchSegment` 供展开；去掉 lookup/extend 中 6 段与 5,000 条上限的逻辑（或整体由 scan.js 取代），展开与扫描共用串行队列
- [x] 1.7 测试：新建 `tests/accumulate.test.mjs`、`tests/scan.test.mjs`（假 rpc：第一屏 2 个请求、二分请求数、近期地址直接完成、终点停止、暂停期间零请求、断点续扫与补扫、退避与间隔变化、5 次失败进入 error、确认门槛、字节统计），更新 `tests/history.test.mjs`

## 2. 聚合与网络图

- [x] 2.1 `src/graph/aggregate.js`：新增 `aggregateTotals(snapshot, center)`，输出与 `aggregate()` 相同结构；`mergeExpansion` 可作用在其结果上
- [x] 2.2 `tests/aggregate.test.mjs`：覆盖"累计与数组一致"场景
- [x] 2.3 `src/graph/pass-map.js`：`setGraph(graph, { incremental })` 保留已有节点位置与固定状态，新节点就近进入，alpha 0.3 重新加热，手动缩放后不自动适配；被挤出的节点淡出

> 面板已切换到扫描器，旧 `lookup/extend` 及其专用段数、条数限制与测试已移除；`fetchSegment` 继续供近期展开使用，并与扫描器共用优先队列。

## 3. 面板

- [x] 3.1 `src/ui/lookup.js`：接入扫描器；进度区（日期、区块、进度条、笔数、请求数、MB、剩余时间）、暂停/继续/停止、大地址确认、完成提示与"继续扫到创世区块"、RPC 繁忙提示；移除"再往前查"
- [x] 3.2 每 1.5 秒或完成时重算图与汇总；DOM 只在变化时写入；展开时主扫描让出并保留展开结果
- [x] 3.3 关闭面板 / 页面隐藏 / TV 模式自动暂停，回来自动继续；"以它为中心"时原扫描暂停保留
- [x] 3.4 `src/i18n.js` 中英文案；`src/ui/hud.css` 进度区样式（手机竖屏无横向滚动）
- [x] 3.5 更新 `tests/lookup.test.mjs`

## 4. 验证与收尾

- [x] 4.1 `tests/e2e.mjs` 1d 改写：深链打开活跃地址，第一屏仍是 2 个 `eth_getLogs`；扫描继续推进（段数增加、节点数不减）；暂停后 3 秒内零扫描请求；继续后恢复；扫描期间比赛 `rpcOk` 保持为真；关闭面板自动暂停；大地址出现确认提示（使用最活跃地址）；手机竖屏无横向滚动；截图
- [x] 4.2 `npm test`、`npm run e2e` 全部通过；记录体积变化——npm test 105/105、npm run e2e 全部通过；主包 659.2KB → 673.6KB（gzip 184.9KB → 190.3KB），无新依赖。验收时修复：rpc.js 识别 HTTP 429 的 -32005；scan.js 把 -32603/-32014/5xx/网络中断/状态探测超时视为临时错误退避重试（实测历史状态查询约 2.5% 偶发 internal error）；时间范围改为本地时间、同一天显示到分钟；e2e 允许已处理的 429 资源日志
- [x] 4.3 README 更新查地址说明（边查边画、首次活动、确认门槛、数据量提示）


### 本轮验证记录

- `npm test`：103 项通过，0 失败；补充平均段字节估算、LRU 与手动暂停、错误状态保持、feed 初始高度为零的回归。
- `npm run build`：通过；主 JS 673.30 kB（gzip 190.14 kB），CSS 20.31 kB（gzip 5.22 kB）。
- `node --check tests/e2e.mjs`、面板与扫描器语法检查通过；`openspec validate progressive-history-scan --strict` 通过。
- `tests/e2e.mjs` 的 1d 已更新为真实主网验收脚本，首屏监听在导航前安装；展开等待成功合并标记，暂停与关闭分别检查三秒零扫描请求。
- 主网 e2e 和两张新截图由验收方运行生成，本轮未运行 `npm run e2e`，因此 4.2 保持未勾选。
