## Context

比赛引擎 `src/match/engine.js` 维护本场状态 `S`：比分、两队传球、抢断、射门、流转、最大一脚、上场笔数。到 90 分钟时发出 `fulltime` 事件，6 秒后 `resetMatch` 清零。界面只在终场时弹一条横幅，没有任何可以留下来的东西。

约束：静态站、只读公开 RPC、数据量小、不做竞猜、不用真实球队名、不暗示官方。战报卡要能直接截图式分享，同时页面上的声明也必须出现在图片上，防止图片脱离页面传播后被误认为官方作品。

## Goals / Non-Goals

**Goals:**
- 终场时零额外请求地生成战报，图片在浏览器里本地画出，可下载、复制、分享。
- 战报内容全部来自本场已上场的转账，和页面上看到的比赛一致。
- 图片自带声明和页面网址。

**Non-Goals:**
- 不做服务端渲染、不做 OG 图片、不上传图片、不生成可分享的战报链接（静态站没有存储）。
- 不保存到 localStorage（战报只是本次观看的纪念，刷新即清空，避免积累数据）。
- 不做进球回放（roadmap 下一项）。
- 不把查地址的网络图导出为 PNG（以后可复用本次的绘制工具再做）。

## Decisions

### 1. 快照在引擎里累积，终场时冻结
引擎在 `startEvent` 里已经知道每一笔上场转账的动作、出脚号位和接球号位，因此在同一处追加本场记录：
- `goals`：`{ minute, team, idx, addr, amount, hash, id }`，在 `finishEvent` 确认进球时追加（终场后落地的进球也计入比分，所以同样计入）
- `touches`：`Map<addr, { team, idx, count, amount }>`，出脚方和接球方各计一次触球（零地址不计）
- `links`：`Map<'t:i>t:i', count>`，只记传球和抢断（出脚号位 → 接球号位）
- `firstBlock` / `lastBlock`：本场上场转账的最小和最大区块号
- `startedAt`：本场开始的墙钟时间

`src/match/report.js` 的 `buildReport(S, { net, endedAt })` 是纯函数，把这些累积值转成可序列化的快照（Map 转数组、排序、截断）。`fulltime` 事件携带 `report`。`resetMatch` 清空累积值。

**为什么不在 UI 层监听 `action:start` 自己累积？** 进球确认和比分只在引擎里是权威的；放在引擎里可以保证战报和比分牌一致，也能在 Node 测试里直接验证。

### 2. 快照字段（语言无关）
```
{ v: 1, match, net: 'mainnet'|'testnet', startedAt, endedAt, firstBlock, lastBlock,
  score: [a, b], passes: [a, b], possession: [a, b], steals, shots, seen, volume, biggest,
  goals: [{ minute, team, idx, addr, amount, hash }...]            // 最多 8 个，按时间顺序
  star: { addr, team, idx, count, amount } | null,                  // 触球最多；相同时金额大者优先，再按地址字典序
  slots: [{ team, idx, count }...]                                  // 22 个号位，按触球汇总
  links: [{ from: [team, idx], to: [team, idx], count }...]         // 最多 40 条，按次数降序 }
```
控球率沿用比分牌的算法：按两队传球数之比，四舍五入；没有传球时 50:50。文字（队名、位置名、标签）在绘制时按当前语言生成，快照里只存键和数字。

### 3. Canvas 绘制
`src/ui/report-card.js` 导出 `drawReport(canvas, report, { t, lang, url })`，画在 1200×675 的画布上（X 卡片 16:9 比例）：
- 左侧：标题行（`FULL TIME · Match N`、网络、日期）、大比分、统计表、进球列表、本场最活跃地址
- 右侧：一块俯视小球场，两队 4-3-3 号位，点的大小按触球次数，连线粗细按次数，颜色用 `TEAM` 的队色
- 底部：页面网址（`location.origin + location.pathname`，不带查询参数）+ 声明
- 字体用系统字体栈（中文依赖系统字体），不加载外部字体、不画外部图片，所以画布不会被污染，`toBlob` 一定可用

号位坐标复用球场布局的 4-3-3 坐标（若现有代码里有可复用的坐标函数则复用，否则在 report-card 里定义一份同样的比例坐标）。

绘制逻辑与 DOM 解耦：布局计算（各元素的位置、截断后的文字）放在可测试的纯函数里，Canvas 调用集中在一个函数里。

### 4. 弹窗与分享
`src/ui/report.js` 导出 `createReport({ t, onOpen })`：
- 监听 `fulltime`：把快照放入最近 3 场列表，显示提示条 15 秒（TV 模式下不显示）
- 工具栏"战报"按钮：没有战报时禁用并提示"终场后生成"
- 弹窗：预览图（`<img>`，src 为 `toBlob` 生成的 object URL，换图时回收旧 URL）、场次切换、按钮
  - 下载：`<a download="arc-night-match-<n>.png">`
  - 复制图片：`navigator.clipboard.write([new ClipboardItem({'image/png': blob})])`，不支持时隐藏按钮
  - 系统分享：`navigator.canShare({ files: [file] })` 为真时显示
  - 发到 X：`https://x.com/intent/post?text=…&url=…`，新窗口打开；文字为当前语言的"第 N 场终场 青队 a : b 橙队 · 本场 n 笔真实 USDC 转账"，不带任何地址
- 语言切换时，若弹窗打开则重画当前战报
- 手机竖屏：弹窗铺满底部，图片按宽度缩放，无横向滚动

### 5. Esc 顺序
`main.js` 统一分派：战报弹窗 → 详情卡 → 查地址面板，一次只关一层。

### 6. 调试接口
- `__debug.endMatch()`：把 `S.start` 往前拨，使下一帧到达 90 分钟，触发真实的终场流程（只改时钟，不注入数据）
- `__debug.reports()`：返回保留的快照数组（深拷贝）

### 7. 进球流程 e2e 不稳定
现象：`1b` 一节偶发"进球计分没变化、没进入庆祝、lastKickoff=null"，改动前的代码同样出现。疑点：注入的射门在队列里被真实转账挤掉（`QUEUE_MAX=12`），或者在注入前已经有更大的真实金额使射门不成立，或者页面不可见时 `trimQueue(3)` 丢弃队列。先定位根因再修；只允许修测试或测试专用的调试接口，不得为了测试改变比赛规则。

## Risks / Trade-offs

- [系统字体在不同设备上宽度不同，文字可能溢出] → 绘制时用 `measureText` 截断并加省略号，长地址一律用缩写。
- [剪贴板写图片在部分浏览器不可用] → 能力检测后隐藏按钮，下载永远可用。
- [X 发推链接不能附图] → 文案说明"图片请下载后附上"，这也是唯一不需要账号授权的方式。
- [战报里出现地址，图片被转发后可能被当作身份关联] → 只用缩写地址；和查地址面板一样，图上不加任何身份标签。
- [引擎多记一些 Map，长时间挂机会不会涨内存] → 每场 reset 清空；只保留 3 份快照，每份数据量为 KB 级。

## Migration Plan

纯前端新增功能，无数据迁移。部署后若有问题，回滚到上一个部署即可。

## Open Questions

- 是否需要半场战报或手动"生成当前比分"的按钮：先不做，看反馈。
