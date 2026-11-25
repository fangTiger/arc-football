# match-report 技术设计

来源变更：`openspec/changes/archive/2026-11-17-add-fulltime-report-card/`

## 模块
- `src/match/engine.js`：本场累积 `goals`、`touches`（Map：地址 → 号位、次数、金额）、`links`（Map：`t:i>t:i` → 次数，只记传球和抢断）、`firstBlock`/`lastBlock`、`startedAt`（墙钟）。`resetMatch` 清空。终场发出 `fulltime({ score, match, report })`；终场暂停期间落地的进球发出 `report:update(report)`。`endMatch()` 只拨时钟，供测试使用。
- `src/match/report.js`：纯函数 `buildReport(S, { net, endedAt })`，输出可 JSON 序列化的快照（`v:1`，见下）。控球率与比分牌同一算法（传球数之比，无传球 50:50）。最活跃地址按触球次数 → 金额 → 地址字典序。进球最多 8 个，连线最多 40 条。
- `src/ui/report-card.js`：`drawReport(canvas, report, { t, lang, url })` 画 1200×675；`reportLayout(report)` 和 `fitText(measure, text, maxWidth)` 是可在 Node 中测试的纯函数。号位坐标复用 `src/render/players.js` 的 `FORM`，青左橙右（橙队横纵坐标同时镜像）。只用系统字体栈，不画外部图片，因此画布不会被污染。
- `src/ui/report.js`：`createReport({ getUrl })`，内存保留最近 3 份（最新在前），提示条 15 秒，工具栏 `#reportBtn`，弹窗 `#report`。图片经 `toBlob` → object URL，换图/关闭时回收；用递增 `revision` 丢弃过期回调。复制图片、系统分享做能力检测；发到 X 用 `x.com/intent/post`，文字不含地址，网址不带查询参数。

## 快照字段
```
{ v, match, net, startedAt, endedAt, firstBlock, lastBlock, score, passes, possession,
  steals, shots, seen, volume, biggest, goals[{minute,team,idx,addr,amount,hash}],
  star{addr,team,idx,count,amount}|null, slots[22]{team,idx,count}, links[{from:[t,i],to:[t,i],count}] }
```
文字一律在绘制时按当前语言生成，快照里只存数字和键。

## 交互约定
- Esc 顺序：战报弹窗 → 详情卡 → 查地址面板（`src/main.js` 统一分派）。
- TV 模式隐藏入口、提示条并关闭弹窗；快照照常保留。
- 调试接口：`__debug.endMatch()`、`__debug.reports()`、`__debug.openReport(i)`。

## 测试
- `tests/report.test.mjs`：快照规则、引擎累积与重置、截断、布局。
- `tests/report-ui.test.mjs`：弹窗模块的保留、替换、TV 行为。
- `tests/e2e.mjs` 1e：真实主网页面快进终场，检查零额外请求、图片尺寸、下载名、X 文案、语言重画、Esc 顺序、TV、手机布局；1b 进球流程改为隔离真实轮询并逐笔等待预热上场，消除偶发失败。
