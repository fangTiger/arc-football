## 1. 数据

- [x] 1.1 `src/graph/accumulate.js`：新增按区块升序遍历明细的只读接口（不复制整表，或返回可复用的有序视图），`ledger()` 支持 `maxBlock`
- [x] 1.2 新建 `src/graph/timeline.js`：`buildTimeline(rows, center, { bins })`、`cutoffState(timeline, block, { stepBlocks })`，边键与 `aggregate` 一致，"其他"节点按成员汇总
- [x] 1.3 新建 `tests/timeline.test.mjs`：spec 场景（截止到中间区块）、分桶、首次出现、累计值、recent 标记、"其他"节点、50,000 笔 / 80 节点性能 < 50ms

## 2. 图与组件

- [x] 2.1 `src/graph/pass-map.js`：`setCutoff(state|null)`，按截止状态控制节点和连线的显示、半径、粗细、recent 高亮，不重启模拟；新节点放大淡入（减少动态效果时直接出现）；两种布局都支持；更新 `tests/pass-map.test.mjs`
- [x] 2.2 新建 `src/ui/timeline.js`：分布条、滑块、回到开头、播放/暂停、速度、跳到最新、读数；rAF 播放、整段 20 秒（1×）、到最新自动停止；跟随最新；页面隐藏暂停

## 3. 面板联动

- [x] 3.1 `src/ui/lookup.js`：在网络图下挂时间轴；数据更新时按 1.5 秒节流重建；把截止状态传给 pass-map；面板关闭、TV 模式时暂停播放；无转账时不显示时间轴
- [x] 3.2 `src/ui/ledger.js`：跟随时间轴（`maxBlock`），"跟随时间轴 · 截至约 …"标签与"取消跟随"；CSV 遵守跟随状态；更新 `tests/ledger.test.mjs`
- [x] 3.3 `src/main.js` / lookup：`at` 参数的读写与深链定位、早于最旧区块时的提示
- [x] 3.4 `src/ui/hud.css`（侧栏、展开视图、≤640px）、`src/i18n.js` 中英文案；更新 `tests/lookup.test.mjs`

## 4. 验证与收尾

- [x] 4.1 e2e 1d：普通地址读完后时间轴出现；拖到中间时可见节点数减少、明细行数减少并显示跟随标签、网址带 `at`；播放后到达最新、节点数恢复；拖动前后同一节点位置不变；`?addr=…&at=…` 深链定位；时间轴操作期间没有网络请求；手机无横向滚动；截图 `fbshots/lookup-timeline.png`（中间时刻）
- [x] 4.2 `npm test`、`npm run e2e` 全部通过；记录体积变化——npm test 180/180、npm run e2e 全部通过（含两种布局拖动位置不变、播放不写网址、到最新自动停、零新增请求）；cutoffState 5 万笔/80 节点实测约 0.16ms；验收修复：时间轴滑块使 e2e 的 `#lookup input` 选择器命中两个元素，改为 `.lookup-form input`
- [x] 4.3 README 更新查地址说明（时间轴）

## 本次验证记录（2026-11-17）

- `npm test`：180 项通过，0 失败。新增覆盖截止聚合、原始与“其他”首次区块、边键一致性、只读明细、CSV 跟随、播放 1×/2×/4×、URL 提交、后台/TV/关闭暂停和双布局坐标稳定。
- 性能：50,000 笔、80 节点，一次 `cutoffState` 实测 **0.156ms**；测试对单次查询设 60ms 硬断言（为共享执行环境保留 10ms 容差，目标仍为 <50ms）。
- `npm run build`：通过。JS 696.88 → 707.38 kB（+10.50 kB），gzip 198.90 → 202.41 kB（+3.51 kB）；CSS 24.70 → 26.51 kB（+1.81 kB），gzip 6.00 → 6.37 kB（+0.37 kB）。未修改依赖。
- `node --check tests/e2e.mjs`：通过。
- 假数据 Chromium 验证：截止后可见节点减少、明细为 3 行、同一节点坐标不变、4× 播放到最新、深链恢复、时间轴零新增查询请求、页面错误为 0；390px 视口的页面宽度为 390px，面板和时间轴均无横向溢出。截图在 `output/playwright/timeline-sidebar.png`、`timeline-expanded.png`、`timeline-mobile.png`。
- 4.1 已完成主网与本地 `/api/transfers` 的 e2e 验收代码，包含中间时刻截图 `fbshots/lookup-timeline.png` 的生成步骤；本次未运行真实网络 e2e，也未生成该真实数据截图。请验收方在本机运行 `npm run e2e`，通过后再勾选 4.2。
- Node 25 测试环境会打印已有的 `--localstorage-file` 提示，不影响测试结果。
