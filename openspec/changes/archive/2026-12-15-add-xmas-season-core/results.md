# 第一阶段 A 验收结果

## 交付

- 节日按本地历日开启和退场。品牌卡开关立即切换节日状态，会话关闭偏好和跨访仪式记录各自有明确的存储期限。支持 URL 时间与开关覆盖，并提供 `season:state`、`getSeasonState()` 和 `window.__debug.season()`。
- 城市加载页以低优先级请求节日静帧和构建清单，城市首帧后导入外景。季外和强制关闭时不下载。雪花、屋顶、路肩、立面顶部和公园积雪复用原有情绪天气和时光机记录。积雪着色器跟城市基础材质在加载遮罩下完成首次编译，切换只更新 uniform。
- 账本圣诞树位于中央公园 `(632, -386)`，检查了场地范围、道路净空和默认鸟瞰。体育场及其标签可见。树灯来自真实 USDC 转账，三分钟内保留鲜亮颜色，挂饰按事件类型解锁。悬停或点击标签可查看本页今日灯数和近一小时的观测最大额。
- 完整开场由开关启动，按已经确认的新区块倒数。连接暂停时显示整秒倒数提示。跳过、同日短版和录制模式已做浏览器验收。`season:ceremony` 与 `season:tree` 为音频提供事件，本变更未编辑音频目录。

## 验证

| 命令 | 结果 |
|---|---|
| `OPENSPEC_TELEMETRY=0 openspec validate add-xmas-season-core --strict` | 通过 |
| `perl -e 'alarm shift; exec @ARGV' 120 node --max-old-space-size=4096 --test --test-timeout=60000 tests/xmas-season.test.mjs` | 6 项通过，另以 `TZ=America/New_York` 重跑 6 项通过 |
| `perl -e 'alarm shift; exec @ARGV' 120 node --max-old-space-size=4096 --test --test-timeout=60000 tests/city-weather.test.mjs` | 10 项通过 |
| `perl -e 'alarm shift; exec @ARGV' 300 node --max-old-space-size=4096 --test --test-concurrency=2 --test-timeout=60000 tests/*.test.mjs` | 1,328 项通过，0 项失败 |
| `perl -e 'alarm shift; exec @ARGV' 300 env NODE_OPTIONS=--max-old-space-size=4096 npm run build` | 城市和独立街机生产构建均通过 |
| `perl -e 'alarm shift; exec @ARGV' 120 node --max-old-space-size=4096 tools/check-bundle.mjs` | 通过 |
| `CITY_E2E_PORT=8962 CITY_E2E_FILTER='节日季：\|宣传录制模式\|城市情绪天气：' perl -e 'alarm shift; exec @ARGV' 900 node --max-old-space-size=4096 tests/e2e-city.mjs` | 三个节日用例、宣传录制模式和常规天气用例均通过。公共 RPC 全部由测试拦截 |
| `node --check` 与 `git diff --check` | 节日脚本、城市接入、天气脚本和 E2E 语法检查通过，差异无空白错误 |

体积实测为应用首包 JavaScript 211.974 kB gzip、3D 城市分块 121.568 kB gzip、节日入口与样式 9.108 kB gzip。首包基线用同一工具链从分支原始版本重建，为 211.702 kB gzip。本次给首包增加 0.5 kB 预算，给城市常驻开关、生命周期和雪材质增加 4 kB，给冬季天气样式与说明增加 1 kB，独立节日入口与样式限制为 12 kB。节日静帧 143,752 字节，按节日状态请求。

## 截图

- 开场点灯开关 [xmas-ceremony.png](../../../output/city-map-e2e/xmas-ceremony.png)
- 点亮瞬间 [xmas-lit.png](../../../output/city-map-e2e/xmas-lit.png)
- 默认鸟瞰、雪景与账本统计卡 [xmas-tree.png](../../../output/city-map-e2e/xmas-tree.png)
- 关闭节日后恢复常规雨景 [xmas-off-rain.png](../../../output/city-map-e2e/xmas-off-rain.png)
- 加载页雪景资产 [city-boot-xmas-1440.webp](../../../public/city-boot-xmas-1440.webp)

## 已知边界

- 树顶金额是快照和本页观测合并后的最大值。现有灯塔快照受巨鲸门槛和实际覆盖范围约束，时光机快照含采样数据。统计卡使用“近一小时已观测最大额”，并在快照缺失时使用可用的本页数据。
- 浏览器验收使用离线 RPC 固定数据。真实 Arc 连接时，完整仪式时长随新区块到达和用户点灯时机变化。
- 退出验收后，`ps` 未发现本次 Node 测试、Vite 或 Playwright 浏览器进程，`lsof` 未发现 8962 监听。未提交、归档或部署。
