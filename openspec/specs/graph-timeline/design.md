# graph-timeline 技术设计（来源：openspec/changes/archive/2026-11-17-add-graph-timeline/）

## Context

查地址的数据进入 `accumulate.js`：按对手方累计总量，另有最多 5 万笔精简明细（`hash, idx, block, from, to, amountRaw, kind, blockTime`），按区块从新到旧排序。网络图由 `aggregateTotals(snapshot)` 生成（前 80 个节点 + 其他），`pass-map.js` 负责 d3-force 布局和 SVG 渲染，支持增量 `setGraph`。时间来自区块估算（索引结果没有区块时间）。

## Goals / Non-Goals

**Goals:** 拖动和播放流畅（5 万笔明细时，每次更新 ≤ 50ms）；播放时布局不跳动；与明细表联动；零网络请求。

**Non-Goals:** 不重新请求历史数据来补全超出 5 万笔的部分；不做"滑动窗口"模式（只看某段时间内的往来），留作以后；不改变 80 节点上限和视觉编码。

## Decisions

### 1. 时间轴数据（`src/graph/timeline.js`，纯函数）
- `buildTimeline(rows, center, { bins = 120 })`：rows 为明细，按区块升序处理一次，得到：
  - `minBlock`、`maxBlock`、等宽分桶的笔数 `bins[]`（用于活动分布条）
  - 每个对手方的"首次往来区块"`firstBlock[party]`
  - 每条边（对手方 × 方向 × 类型，与 aggregate 的边键一致）按区块升序的累计金额与笔数检查点：`edgeSeries[key] = { blocks: [], cumAmount: [], cumCount: [] }`
- `cutoffState(timeline, block)`：二分查找每条边在截止区块的累计值，返回 `{ nodes: Map(id → { visible, amount, count }), edges: Map(key → { visible, amount, count, recent }), totals }`。`recent` 表示该边在截止区块往前一个播放步长内有新转账。复杂度为边数 × log，5 万笔、80 节点时远低于 50ms。
- "其他 N 个地址"节点：用其成员的最早区块作为出现时刻，累计值为成员之和。
- 新数据到达（读取进行中或实时追加）时按 1.5 秒节流重建一次时间轴。

### 2. 网络图截止显示（`pass-map.js`）
- 新增 `setCutoff(state | null)`：`null` 表示显示全部（现状）。否则：
  - 节点：不可见的节点 `opacity 0`、不参与点击；可见节点的半径按截止时的累计金额计算（与现有对数缩放一致）；新出现的节点用 300ms 放大淡入（`prefers-reduced-motion` 时直接出现）。
  - 连线：不可见的隐藏；粗细按截止时累计金额；`recent` 的连线加高亮类（短暂发光）。
  - 不重启力导向模拟，节点位置保持全量图的布局；用户拖动固定节点的行为不变。
- 球场布局同样适用。

### 3. 时间轴组件（`src/ui/timeline.js`）
- 结构：活动分布条（SVG 柱状）+ `input[type=range]`（值为区块号，步长 1）+ 按钮（回到开头、播放/暂停、速度切换 1×/2×/4×、跳到最新）+ 读数。
- 播放：用 `requestAnimationFrame` 推进，整段默认 20 秒（1×），每帧按速度推进区块；到达最新位置自动停止。页面隐藏或面板关闭时暂停。
- 滑块停在最新位置（`maxBlock`）时称为"跟随最新"，此时新数据到达后滑块自动移到新的最新位置；否则保持用户选择的区块。
- 读数：`截至 约 <时间> · <n> 笔 · <m> 个对手方`；时间由区块估算。
- 键盘：滑块原生支持方向键；播放按钮可用 Space/Enter。全部文字走 i18n。

### 4. 明细跟随
- `ledger` 查询新增 `maxBlock` 参数。时间轴不在最新位置时，明细表传入 `maxBlock = 截止区块`，表头显示"跟随时间轴 · 截至约 …"标签和"取消跟随"按钮；取消后显示全部，时间轴不受影响。导出 CSV 时同样遵守当前的跟随状态。

### 5. 网址
- `at=<区块号>`：拖动停止或暂停时用 `history.replaceState` 写入（播放过程中不写，避免频繁更新）；跟随最新时去掉 `at`。打开带 `at` 的链接时，读取到覆盖该区块的数据后自动定位；若该区块早于已读最旧区块，定位到最旧位置并提示。

### 6. 布局与移动端
- 时间轴放在网络图正下方，展开视图和侧栏都显示；≤ 640px 时按钮缩为图标，分布条高度减小，无横向滚动。TV 模式随面板一起隐藏。

## Risks / Trade-offs

- [超过 5 万笔时只能回放最近部分] → 在时间轴上提示"仅覆盖最近 5 万笔"，汇总仍覆盖全部。
- [时间是估算的] → 内部全部按区块号计算，界面标"约"。
- [节点集合以全量前 80 为准，早期的小对手方可能被归入"其他"] → 与现有图一致；"其他"节点同样随时间出现和变大。
