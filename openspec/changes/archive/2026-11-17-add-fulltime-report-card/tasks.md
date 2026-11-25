## 1. 引擎累积与快照

- [x] 1.1 在 `src/match/engine.js` 的本场状态里累积 goals、touches、links、firstBlock/lastBlock、startedAt，`resetMatch` 时清空
- [x] 1.2 新建 `src/match/report.js`：纯函数 `buildReport(S, { net, endedAt })`，按 spec 的计算规则生成可序列化快照（控球率、最活跃地址、22 个号位、前 40 条连线、最多 8 个进球）
- [x] 1.3 `fulltime` 事件携带 `report`；终场哨后落地的进球同步更新已保留的最新快照
- [x] 1.4 新建 `tests/report.test.mjs`：覆盖有进球、零上场、最活跃地址并列、连线截断、控球率与比分牌一致、reset 后清空

## 2. 绘制

- [x] 2.1 新建 `src/ui/report-card.js`：`drawReport(canvas, report, { t, lang, url })` 画出 1200×675 战报，只用系统字体，不画外部图片
- [x] 2.2 布局计算与文字截断拆成纯函数，并在 `tests/report.test.mjs` 中测试截断不越界
- [x] 2.3 页脚画出页面网址（不带查询参数）和非官方声明

## 3. 弹窗与入口

- [x] 3.1 新建 `src/ui/report.js`：保留最近 3 份快照、终场提示条（15 秒）、工具栏战报按钮（无战报时禁用）
- [x] 3.2 弹窗：预览图、场次切换、下载、复制图片（能力检测）、系统分享（能力检测）、发到 X、关闭；回收旧的 object URL
- [x] 3.3 语言切换时重画打开中的战报；TV 模式隐藏按钮、提示条和弹窗
- [x] 3.4 `src/main.js` 接线：Esc 顺序为战报弹窗 → 详情卡 → 查地址面板；`__debug.endMatch()`、`__debug.reports()`
- [x] 3.5 `index.html`、`src/ui/hud.css`、`src/i18n.js`：按钮、弹窗样式（含手机竖屏），中英文案

## 4. 测试与收尾

- [x] 4.1 排查 `tests/e2e.mjs` 1b 进球流程偶发失败的根因并修复（只改测试或测试专用调试接口）——根因：队列上限 12，射门注入时预热传球可能被挤出、真实上场也会改变队列和射门门槛；改为 1b 隔离真实轮询并逐笔等待预热上场，e2e 已通过
- [x] 4.2 `tests/e2e.mjs` 新增战报一节：endMatch 后有快照且无新增 RPC 请求、按钮可用、弹窗打开、图片 1200×675、切换语言重画、Esc 顺序、TV 模式隐藏、手机竖屏无横向滚动，并截图 `fbshots/report*.png`
- [x] 4.3 `npm test` 与 `npm run e2e` 全部通过；记录打包体积变化——npm test 70/70，npm run e2e 全部通过；主包 645.6KB → 659.2KB（gzip 179.8KB → 184.9KB），无新依赖
- [x] 4.4 README 增加"终场战报"说明
