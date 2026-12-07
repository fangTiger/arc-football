# 合成大牛马街机交付记录

## 实现

- 在 Mars Roadster 右侧接入《合成大牛马》。地图和游戏厅记分牌均显示「2 台街机 · 1 个占卜亭在营业」。Canvas 屏幕循环播放实习生相撞、闪光升职和试用期职级牌。
- 宿主沿用 D1 的 `openMiniGame(entry, { lang, place })` 命名，另接收 `onExit`。本次同步打开 iframe 并返回退出函数，便于游戏厅在路由离开时清理。调试入口为 `window.__debug.minigame()`。
- `place.pauseRendering()` 暂停激活场所的画面更新和渲染，保留后台逻辑。关闭弹层后 iframe 先切到 `about:blank` 再移除，介绍卡关闭，镜头回到街机排。
- `node tools/sync-niuma.mjs` 已从默认的 `../niuma` 构建并复制完整 `dist/`。源分支为 `feat/web-bilingual`，提交为 `073cf1a45f8f4f7cc957de7ca43b7473fe63a887`。逐文件对比通过，新增的 `VERSION.json` 记录了来源和 UTC 构建时间，源仓库的 Git 工作区保持干净。源构建有一条 Vite 大分块提示，构建正常退出。

## 体积

| 项目 | 构建测量 |
| --- | ---: |
| 首包 JavaScript | 208.808 kB gzip |
| 首包 JavaScript 与样式 | 215.407 kB gzip |
| 游戏厅入口与样式 | 11.505 kB gzip |
| 游戏厅及所需分块 | 47.387 kB gzip |
| `public/games/` 单列，按需加载 | 690.717 kB 原始体积（7 个文件） |

游戏厅高档渲染实测为 166 次 draw call、88,906 个三角面，街机特写为 102 次 draw call、64,304 个三角面。

## 验证

- `npm test` 通过 492 项。改动的 JavaScript 文件均通过 `node --check`，`git diff --check` 通过。
- `npm run build` 成功，`tools/check-bundle.mjs` 通过体积预算和源码检查。
- `CITY_E2E_FILTER='游戏厅' npm run e2e:city` 使用桌面 Chrome 执行两个游戏厅用例。中英文游戏首页均可加载，iframe 获得焦点，打开期间场所画面暂停。中文使用返回按钮，英文将焦点置于父页后用 Esc，均验证了 iframe 清理和游戏厅恢复。
- 内嵌用例把父页现有城市 RPC 指向本地夹具，完整记录页面和 iframe 的请求，断言外部请求为零。原外链用例用浏览器拦截模拟弹出页。两项用例均没有放行公网请求。
- `openspec validate add-arcade-niuma --strict` 严格校验通过。

## 截图

四张 PNG 均为 1440 × 900，位于 `output/arcade-niuma/`。

- `01-cabinet-zh.png` 显示街机近景和两位实习生，取景时隐藏介绍卡。
- `02-detail-zh.png` 显示介绍卡、升职提示和试用期职级牌。
- `03-game-zh.png` 显示弹层内的中文游戏首页。
- `04-game-en.png` 显示弹层内的英文游戏首页。

## 3.1、3.2 街机直达按钮

桌面总览通过 DOM 显示两台街机和占卜亭的霓虹按钮。交互区域至少为 96 × 36 px，按钮在屏幕中央略偏下，每帧更新投影。人物与场景网格的遮挡每 200 毫秒采样一次。锚点出画或位于相机背面、切换场所、打开介绍卡或弹层时隐藏按钮。离开游戏厅时卸载 DOM 并取消点击监听。

直达按钮复用现有内嵌弹层和外链启动逻辑。点击街机屏幕的其他位置仍可打开介绍卡和推近镜头。

- `npm test` 通过 492 项。改动的 JavaScript 文件通过 `node --check`，`git diff --check` 通过。
- `CITY_E2E_FILTER='游戏厅' npm run e2e:city` 通过两个桌面用例，包含构建和体积预算检查。牛马在中英文总览里均可直接打开游戏弹层，介绍卡保持关闭。拦截后的 Mars Roadster 在新标签页打开，`window.opener` 为空且无 referrer。用例验证了按钮尺寸、占卜亭双语金额、即将上架的机位无按钮，以及弹层打开和离场时按钮的状态。公网请求放行数为 0。
- 用 Three.js 射线单独验证了静态物体和移动人物的遮挡、200 毫秒采样间隔、出画、相机背面和监听清理。
- `openspec validate add-arcade-niuma --strict` 严格校验通过。
- 中文截图 `output/arcade-niuma/05-play-buttons-zh.png`，英文截图 `output/arcade-niuma/06-play-buttons-en.png`，均为 1440 × 900。

## Claude 验收（2026-12-07）

- 截图复核：街机屏幕动画、介绍卡、弹层内中英文游戏首页、总览里的“▶ PLAY”和“▶ 起卦 · 0.05 USDC”按钮都已到位；即将上架的街机没有按钮。
- 核心改动审阅：`src/place/host.js` 的暂停只停画面，场所生命周期、后台比赛和数据查询照常；渲染时间改为累加每帧间隔，暂停结束后动画不会跳。
- 验证（只跑相关测试）：
  - `npm test` 492 项通过；
  - e2e 的“游戏厅”和“场所介绍”两组通过。
- 体育场首次进场帧（遗留项）：本机负载很高（load average 约 39），新版本测到 143 ms 和 56 ms；在同样负载下，上一个提交 a7fee67 测到 39 ms（通过）和 96 ms（失败）。判断是负载波动，不是本次回退。最终验收前，在空闲机器上再测一次。
