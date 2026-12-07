## 1. 实现

- [x] 1.1 `tools/sync-niuma.mjs`：构建 niuma，复制到 `public/games/niuma/`，写 VERSION.json；执行一次，把产物纳入仓库
- [x] 1.2 `src/minigames/host.js` 最小版：全屏弹层、同源 iframe、语言参数、暂停和恢复渲染、顶栏返回、关闭时释放；`window.__debug.minigame()`
- [x] 1.3 游戏厅：catalog 加 `embed` 项和路径校验；介绍卡“开始玩 →”；街机屏幕 Canvas 动画；计数文案
- [x] 1.4 `check-bundle` 排除 `public/games/`；单测（embed 路径校验、计数）

## 2. 验收（只跑相关测试）

- [x] 2.1 `npm test`；`CITY_E2E_FILTER='游戏厅'` 的 e2e：开始玩时弹层里的 iframe 加载成功（检查 iframe 内出现游戏标题），回到游戏厅后 iframe 被移除，全程没有外部请求
- [x] 2.2 截图：街机、介绍卡、弹层内游戏首页（中英）
- [x] 2.3 严格校验

## 3. 追加：街机直达按钮（12-07 用户要求）

- [x] 3.1 每台可玩街机和占卜亭的屏幕上显示投影跟随的“▶ PLAY”按钮，点击直接启动；占卜亭的按钮写“▶ 起卦 · 0.05 USDC”；被遮挡、离开画面或进入特写时按策略显示或隐藏；即将上架的街机不显示
- [x] 3.2 e2e：从游戏厅总览直接点“▶ PLAY”打开牛马弹层；点 Mars Roadster 的按钮打开新标签页（拦截）；截图（总览中、英）
