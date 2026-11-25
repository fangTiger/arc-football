## Context

查地址的数据由 `index-source.js`（索引）或 `scan.js`（RPC 后备）读取，进入 `accumulate.js` 的流式累计器。累计器只保留全局最新 20 条和每个对手方最新 20 条样本，所以面板只能显示 20 条，也没有逐笔详情入口。详情卡 `card.js` 目前只服务比赛事件（依赖 `seenAt`、`kind`、`reasonArgs`）。面板是固定 520px 的右侧抽屉。

## Goals / Non-Goals

**Goals:** 每一笔已读转账都能在表里找到并打开详情；大屏查看网络图与明细；不增加网络请求；内存有上限。

**Non-Goals:** 不做服务端分页明细（会消耗额度）；不做身份标签；不改变数据读取逻辑。

## Decisions

### 1. 精简明细（累计器）
- `createAccumulator(center, { ledgerMax = LEDGER_MAX })`，`LEDGER_MAX = 50000`。每条只存 `{ hash, idx, block, from, to, amountRaw(BigInt), kind('erc20'|'native'|undefined), blockTime }`，按区块从新到旧插入（数据源基本按新到旧到达，实时追加在顶部；用"有序数组 + 二分插入"）。
- 超过上限时丢弃最旧的条目，并记录 `ledgerDropped`。
- `snapshot()` 不再复制明细（避免每 1.5 秒复制 5 万条）；新增 `ledger({ dir, party, sort, page, size })` 只返回所需的一页和总数，以及 `ledgerStats()`。

### 2. 明细表（`src/ui/ledger.js`）
- 纯函数：`filterRows(rows, { dir, party, minAmount })`、`sortRows(rows, sort)`、`pageRows(rows, page, size)`、`toCsv(rows, { t })`（RFC 4180 转义；字段：时间 ISO、方向、发送方、接收方、金额（6 位小数字符串）、类型、动作、区块、交易哈希）。
- 渲染：`createLedger(host, { onOpen, t })` → `{ render(view), setFilter(f), state() }`。表头可点击排序；方向筛选为分段按钮；对手方筛选显示为可清除的标签；分页"上一页 / 第 n/m 页 / 下一页"。
- 行内容全部用 `textContent`；整行是 `<button>`（或 `role="button"` + 键盘可达），点击调用 `onOpen(row)`。
- 动作：复用 `rules.js` 的 `teamOfAddr`（零地址 → 界外/出界，同队传球，跨队抢断）。
- CSV 导出：`Blob` + `URL.createObjectURL` + `<a download="arc-address-<短地址>-<日期>.csv">`，导出后回收 URL。导出当前筛选结果的全部行（不只当前页）。

### 3. 详情卡支持查地址来源
- `card.open(ev, { source: 'lookup', center })`：
  - "读到于 X 前"改为"约 X 前（按区块估算）"（有 `blockTime` 时）；
  - 新增"类型"一行：ERC-20 / 原生 USDC；
  - 动作和映射原因按地址规则现算（`reasonText(ev, kind)`，不依赖比赛的射门历史；射门只存在于比赛中，查地址来源不显示射门）；
  - "方向"：相对中心地址的转出/转入/自转。
- 明细类型仅保留 `erc20` / `native`，不混用比赛动作 `kind`。索引提供准确类型；明确来自 ERC-20 合约的邻居查询与比赛追加可标记 ERC-20。系统日志无法无额外请求区分时保留 `undefined`，界面和导出显示“暂不可用”。
- 详情卡 `z-index` 高于展开视图；打开详情卡时不移动比赛镜头（查地址来源的转账不一定在场上）。

### 4. 展开视图
- `#lookup` 增加 `.expanded` 类：`top:68px; left:16px; right:16px; bottom:16px; width:auto`，内部用 CSS Grid：`grid-template-columns: minmax(0, 1.4fr) minmax(360px, 1fr)`，左侧网络图高度占满（`map.resize()`，图自动适配一次），右侧滚动。
- 展开时 `body.lookup-expanded`：隐藏 `#feed` 和左侧统计面板，避免遮挡；比赛渲染继续。
- 网址：展开时 `view=full`，收起时去掉；`?addr=…&view=full` 深链直接以展开视图打开。
- ≤ 640px：按钮隐藏，不进入展开视图（已经全屏）；明细表在窄屏用两行卡片式布局，无横向滚动。

### 5. 图与表联动
- 点击节点：除现有"展开 / 以它为中心"外，新增"只看与它的转账"，设置明细表的对手方筛选；点击边：直接设置筛选，并在选中区显示该边的转账（可逐笔打开）。
- 明细表的对手方筛选标签可清除，清除后恢复全部。
- 展开邻居后，不含原中心的边使用已读扩展数据在本地生成两端明细，单独缓存筛选/排序结果；方向以该边发送端为参照，标签显示两端地址。含原中心的边仍以原中心为参照。

### 6. Esc 顺序
`main.js` 统一分派：战报弹窗 → 详情卡 → 收起展开视图 → 关闭面板，一次一层。

## Risks / Trade-offs

- [5 万条明细的内存] → 每条约 150–200 字节，约 10 MB 上限；超过即丢最旧并提示。
- [排序 5 万行的耗时] → 只在排序或筛选条件变化时计算一次并缓存排序结果；新数据到达时按 1.5 秒节流重算。
- [估算时间不精确] → 统一标注"约"；区块号和浏览器链接是精确的。
