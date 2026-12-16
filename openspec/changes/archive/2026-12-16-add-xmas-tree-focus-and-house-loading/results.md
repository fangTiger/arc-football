# 圣诞树近景与进屋加载验收

## 测量条件

本机 Mac，Vite 构建预览，端口 8962，Playwright Chromium 的 ANGLE Metal。以 1440×900、同一节日预览日期 `2026-12-20T21:30`、城市启动完成后等五秒为起点。用工具栏按钮采集无悬停预取的冷进屋，用室内按钮回城，再用工具栏重新进入。计时终点为目标场所稳定，室内加载画面已淡出。计时只记录，断言覆盖流程和交互。

```bash
CITY_E2E_PORT=8962 XMAS_CPU_PROFILE=1 perl -e 'alarm shift; exec @ARGV' 600 node --max-old-space-size=4096 tests/measure-xmas-entry.mjs
```

| 操作 | 改前可操作 | 改后可操作 | 改后加载页首个观测帧 | 改后最长帧间隔 |
|---|---:|---:|---:|---:|
| 冷启动后首次进屋 | 3,944 ms | 1,233 ms | 14 ms | 106 ms |
| 再次进屋 | 1,930 ms | 1,253 ms | 7 ms | 239 ms |
| 回城 | 1,725 ms | 27 ms | 直接恢复 | 27 ms |

两次进屋的加载页淡出后第一秒都未记录到 50 毫秒以上的长任务。再次进屋的 227 毫秒长任务发生在遮罩下。回城未触及 300 毫秒阈值，因此直接恢复城市。总览前后取景和固定地标一致，实时交易、标注与雪花随运行变化。[改前计时](../../../output/city-map-e2e/xmas-entry-before.json) · [改后计时](../../../output/city-map-e2e/xmas-entry-after.json)

## 性能定位

- 同机改前基线的首次入场出现约 293 毫秒和 2,338 毫秒两段主要长任务。CPU 采样显示初次同步窗景读回，最长一段主要落在旧交叉淡化的着色器链接与程序信息读取。用户原记录为约 8.6 秒，另一次同机 8962 基线为 3.944 秒，二者分别保留。
- 先显示门页，再捕获窗景。贴图通过每段约五毫秒的任务推进，与反射环境就绪后发出的着色器预编译重叠。高刷新率下 Chrome for Testing 的窗景异步读回以及仅靠后台轮询的着色器链接曾停滞，窗口改为在遮罩内读回 256×256 像素，必要时在等待编译期间提交一次实际离屏绘制。之后在遮罩内渲染两帧，再淡出。
- 进屋使用门页代替原 1.7 秒交叉淡化，回城恢复停放的城市与原镜头。回城是否需要遮罩以实测最长帧间隔判断。

## 截图

- 圣诞树近景 [中文](../../../output/city-map-e2e/xmas-entry-focus-zh.png) · [英文](../../../output/city-map-e2e/xmas-entry-focus-en.png)
- 加载阶段「抖掉鞋上的雪」 [中文](../../../output/city-map-e2e/xmas-entry-loading-modules-zh.png) · [英文](../../../output/city-map-e2e/xmas-entry-loading-modules-en.png)
- 加载阶段「给灯串通电」 [中文](../../../output/city-map-e2e/xmas-entry-loading-shaders-zh.png) · [英文](../../../output/city-map-e2e/xmas-entry-loading-shaders-en.png)
- [室内首帧](../../../output/city-map-e2e/xmas-entry-first-frame.png)
- 城市总览 [改前](../../../output/city-map-e2e/xmas-entry-overview-before.png) · [改后](../../../output/city-map-e2e/xmas-entry-overview-after.png)

## 插画接入

场所面板仍调用 `createStoryArt(p.id)`。素材就绪后在 `src/world/story-art-data.js` 中补入 `xmas-house` 条目，`file` 用 `28-Christmas-Tree`，并在 `public/stories/` 放入 `28-Christmas-Tree-720.webp` 和 `28-Christmas-Tree-1800.webp`。浏览器用例仅在测试响应中注入条目和现有图片，验证两档图可显示及放大。

## 回归

- 224 项小屋、节日、路由、插画及关联城市单测通过。单测限时 120 秒，单文件限时 60 秒，Node 堆上限 4 GB。
- 8962 共覆盖 29 个不同的相关端到端场景，分轮通过。包括树和小屋模型拾取、工具栏、树卡、场所面板、放映厅、旧炉边链接、历史恢复、关季、取消等待、加载故障，以及现有小屋玩法。贺卡和放映厅用例按加载画面揭开后的可操作时点继续，保留原玩法断言。
- `npm run build`、`node tools/check-bundle.mjs`、`openspec validate add-xmas-tree-focus-and-house-loading --strict` 与 `git diff --check` 均通过。首包脚本与样式为 221.811 kB gzip，城市静态脚本为 435.402 kB gzip，均在原预算内。
- 逐张检查近景、加载两阶段、室内首帧及总览对照。实际圣诞树题图待素材接入。
- 收尾用 `ps` 和 `lsof` 复查，本次 Node、Chromium 和 8962 监听均已退出。
