## 1. 准备

- [x] 1.1 安装 `d3-force`（锁定精确版本），确认打包体积增加不超过 20KB（gzip 前）——实测 d3-force@3.0.0 压缩后 15.0KB；整个功能（含面板、图谱、数据层、文案）让主包从 604.4KB 增加到 645.6KB（gzip 163.6KB → 179.8KB）
- [x] 1.2 在 `src/config.js` 新增常量：每段区块数 10000、最多段数 6、请求间隔 300ms、退避 2000ms、缓存 TTL 60s 和容量 20、聚合上限 5000、节点上限 80、展开新邻居数 10
- [x] 1.3 在 `src/match/rules.js` 新增 `roleOf(idx)`（0 门将、1–4 后卫、5–7 中场、8–10 前锋）和 `roleShort(idx)`，补充 `tests/rules.test.mjs`

## 2. 数据层（chain/history）

- [x] 2.1 新建 `src/chain/history.js`：`fetchSegment(net, addr, from, to)`，串行发送方和接收方两次 `getLogs`，复用 `parseLog` 校验
- [x] 2.2 实现 `-32005` 退避重试一次、`-32012` 和超时时二分区间（最多 2 层）
- [x] 2.3 实现查询串行队列（同一时刻最多一个查询）和 LRU 缓存（键为网络、地址、区间，TTL 60s，容量 20）
- [x] 2.4 实现 `lookup(addr)` 和 `extend(addr)`：按段累积结果，最多 6 段，超过 5000 条时截断并带上 `truncated` 标记
- [x] 2.5 新建 `tests/history.test.mjs`：用假 `rpc` 测试请求数、串行间隔、退避、二分、缓存命中、6 段上限、截断

## 3. 聚合（graph/aggregate）

- [x] 3.1 新建 `src/graph/aggregate.js`：`aggregate(transfers, center)` 输出节点和边（类型、笔数、总额、方向），零地址合并为场外节点
- [x] 3.2 实现 80 个节点上限，超出部分合并为"其他 N 个地址"节点
- [x] 3.3 实现 `mergeExpansion(graph, neighbor, transfers)`：加入与已有节点之间的边，以及金额最大的前 10 个新邻居，仍受上限约束
- [x] 3.4 实现汇总统计 `summarize(transfers, center)`：转出、转入的笔数和金额，对手方数，传球数，抢断数
- [x] 3.5 新建 `tests/aggregate.test.mjs`，覆盖 spec 里"同队与跨队""节点上限"两个场景，以及展开、零地址、一笔交易多条 Transfer

### 第 1–3 组实现说明

- 数据入口：`createHistory({ net, rpc, getHead, sleep, now } = {})`，返回异步方法 `fetchSegment(addr, from, to)`、`lookup(addr)`、`extend(addr)`；另导出便捷入口 `fetchSegment(net, addr, from, to)`。`net` 使用配置中的网络对象，`getHead()` 返回已知高度（整数）；未知时仅补读 `eth_blockNumber`。
- 查询结果：`{ addr, from, to, transfers, truncated }`；`lookup/extend` 另含 `segments` 和 `canExtend`。转账按区块和日志序号降序，去重后只保留最新 5000 条；自转账的发送方和接收方查询结果只计一次。TTL 内复用固定高度快照，过期的 `lookup` 从最新高度重新开始，`extend` 则沿用现有范围继续往前。
- 角色：`roleOf(idx)` 返回位置键 `gk`/`df`/`mf`/`fw`（界面文字由 i18n 翻译），`roleShort(idx)` 返回 `GK`、`DF1`–`DF4`、`MF5`–`MF7`、`FW8`–`FW10`；非法号位返回 `null`。
- 聚合入口：`aggregate(transfers, center)`、`mergeExpansion(graph, neighbor, transfers)`、`summarize(transfers, center)`。节点包含 `id/address/team/idx/role` 和 `sent/received`（各含 `count/amount`）；边包含 `source/target/kind/count/amount/transfers`。汇总返回 `sent/received/counterparties/passes/steals`；对手方包含零地址、不含自身，自转账在转入和转出各计一次。
- 修正原设计的计数冲突：中心 + 79 个邻居 + 其他为 81 个，故溢出时采用中心 + 78 个邻居 + 其他，共 80 个；零地址优先保留为场外节点。设计与 pass-map spec 已同步。
- 每个图快照中的同一邻居只展开一次；重复展开返回等价副本，防止重复计数或逐次加入超过前 10 个新邻居。空间不足时仅使用剩余名额，保留已有节点。
- 验证：`npm test` 为 41/41 通过（原有 18、新增 23）；改动模块的 `node --check` 与 `openspec validate add-address-lookup-pass-map --strict` 通过。测试使用假 RPC、假等待和假时钟，无真实网络请求。

## 4. 网络图渲染（graph/pass-map）

- [x] 4.1 新建 `src/graph/pass-map.js`：用 SVG 渲染节点、边、箭头、双向弯线、图例，文字一律用 `textContent`
- [x] 4.2 接入 `d3-force` 图谱布局：中心固定、电荷斥力、连线弹簧、碰撞；收敛后停止，面板隐藏时暂停
- [x] 4.3 实现球场布局：俯视球场背景，`forceX`/`forceY` 指向 `FORM` 坐标（橙队镜像），场外节点放在边线外；切换时有过渡动画，`prefers-reduced-motion` 时直接落位
- [x] 4.4 交互：缩放和平移、拖拽并固定节点、悬停高亮和提示、点击节点出现"展开 / 以它为中心"、点击边列出转账

## 5. 面板与入口（ui/lookup）

- [x] 5.1 新建 `src/ui/lookup.js`：输入框和校验、地址头部（复制、浏览器链接、队伍和位置）、汇总、网络图容器、本页上场记录（来自 `registry`）、最近转账列表、固定声明
- [x] 5.2 处理加载、空结果（含"再往前查"）、RPC 繁忙（含重试）、截断提示这几种状态
- [x] 5.3 入口：在 `index.html` 和 `hud.js` 加工具栏按钮和快捷键 `/`；`main.js` 解析 `?addr=`；用 `history.replaceState` 同步 `addr` 参数
- [x] 5.4 `card.js`：非零的 From/To 地址旁加"图谱"按钮；Esc 先关详情卡，再关面板
- [x] 5.5 TV 模式隐藏按钮和面板；`hud.css` 加桌面抽屉和手机全屏弹层样式，并确认没有横向滚动
- [x] 5.6 `i18n.js` 补全中英文案（面板、图例、位置名、状态提示、声明）；切换语言时只重绘文字，不重新请求

## 6. 验证与文档

- [x] 6.1 `npm test` 全部通过（截图回归修复后 57/57）
- [x] 6.2 扩展 `tests/e2e.mjs`：深链打开面板、发出的请求数为 2、切换球场布局、展开邻居、手机布局、TV 模式隐藏；截图输出到 `fbshots/`
- [x] 6.3 主网真实地址手动验证一次（活跃地址和空地址各一个），记录响应时间——2026-11-16：活跃地址 18 笔约 1.7s，空地址约 1.0s；e2e 中最活跃地址 2,946 笔、76 个节点，一次查询 2 个请求
- [x] 6.4 更新 README（查地址、网络图、深链、数据量说明）
- [x] 6.5 归档前把 delta 合并到 `openspec/specs/`，为 `address-lookup` 和 `pass-map` 补 `design.md`

## 7. 截图回归修复

- [x] 7.1 图谱每 12 tick 和结束时适配节点及文字包围盒；手动视野接管、新图与布局切换恢复，补充 67 节点回归测试
- [x] 7.2 球场草皮、亮线、小节点成簇、弱化边与隐藏箭头；场外目标移至下边线外，补充布局与交互断言
- [x] 7.3 手机工具栏固定两行、保留全部按钮；无头 Chrome 检查 320/390/640px 中英文均不与比分牌重叠

验证：`npm test` 57/57、`npm run build`、`node --check src/graph/pass-map.js` 通过。浏览器使用本地合成 67 节点数据，未重新执行依赖实时主网数据的完整 e2e；修复截图位于 `output/playwright/`。
