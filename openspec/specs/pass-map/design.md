# pass-map 技术设计

- `graph/aggregate.js`（纯函数，有单元测试）：
  - `aggregate(transfers, center)`：只聚合一跳邻居。边按"来源 : 目标 : 类型"合并，类型分 pass、steal、throw、out。节点数上限 80：对手方超过 79 个时，保留 78 个加一个"其他"节点；如果有零地址，优先保留它作为场外节点。
  - `mergeExpansion(graph, neighbor, transfers)`：展开一个邻居，只加入它与图中已有节点之间的边，以及金额最大的前 10 个新邻居，仍受总上限约束。同一个邻居在同一个图快照里只展开一次。
  - `summarize(transfers, center)`：统计转出、转入、对手方数、传球数、抢断数。
- `graph/pass-map.js`：`d3-force`（只用 forceSimulation、ManyBody、Link、Collide、X、Y、Center）负责算坐标，SVG 负责渲染，不用 Canvas，也不用完整的图形库。
  - 两种布局共用一个模拟，只换受力：
    - **图谱**：中心节点固定在原点，用电荷斥力、连线弹簧和碰撞力。
    - **球场**：`forceX`/`forceY` 拉向 `pitchTarget()`，也就是 `FORM` 坐标放大后的位置，橙队镜像；电荷斥力很弱，碰撞半径是 r+2，同一号位的节点聚成一簇。场外节点和"其他"节点放在球场外侧下方。
  - 视觉：节点按队上色，场外是灰色，中心节点加白色描边和 ⚽ 标记。传球是实线，抢断是虚线；双向往来画成两条二次贝塞尔弯线，自转账画成小环。节点大小和边粗细都按金额取对数。
  - 节点多（超过 40 个）时缩小节点，地址缩写只在悬停或聚焦时显示。球场布局下隐藏箭头，边的透明度降到 0.25，悬停时再高亮。
  - 自适应视野：模拟每隔几个 tick 和结束时，按节点包围盒计算缩放和平移，缩放范围 0.35–1。用户手动缩放或平移后就停止自适应，直到下一次 `setGraph` 或切换布局。
  - 性能：模拟收敛后自然停止；面板隐藏或进入 TV 模式时调用 `simulation.stop()`；开启 `prefers-reduced-motion` 时同步跑完 tick，直接落位。
- 体积：`d3-force@3.0.0` 压缩后约 15KB；整个功能让主包增加约 41KB（gzip 约 16KB）。

## 渐进更新（2026-11-17，progressive-history-scan）
- 聚合新增 `aggregateTotals(snapshot, center)`，从流式累计快照生成与 `aggregate()` 相同结构的图；已展开的邻居记录在面板中，每次重算后依次 `mergeExpansion`。
- `setGraph(graph, { incremental: true })`：按 id 保留已有节点位置和固定状态，新节点就近进入（图谱在中心附近、球场在所属号位附近），alpha 0.3 重新加热，被挤出的节点淡出；面板每 1.5 秒或状态变化时重算一次。
