## 1. 实现

- [x] 1.1 `src/config.js`：`POLL_MS` 6000、`PICK` 6、`CITY_TOKEN_RATE` 0.5、`CITY_BACKOFF_MS` [6000, 12000, 30000, 60000]、`CITY_BACKGROUND_POLL_MS` 30000、`SCAN_GAP_MS` 400、`SCAN_GAP_MAX_MS` 2000、`HISTORY_GAP_MS` 600；同步更新注释
- [x] 1.2 钟楼 `eth_feeHistory` 改为每 60 秒；钟楼表盘和心跳按出块时间匀速补走（一轮带回多个块时逐格走完，`prefers-reduced-motion` 下只更新数字）
- [x] 1.3 更新受影响的单测（轮询间隔、降级阶梯、令牌桶、挑选笔数、扫描间隔）
- [x] 1.4 e2e：轮询断言改为“首 30 秒请求数 ≤ 每 6 秒 2 个”，上场节奏断言按 6 秒一轮调整；`add-city-map` 的“地图停留 30 秒 `eth_feeHistory` ≤ 2 次”改为 ≤1 次

## 2. 验收（主网只用小数据量）

- [x] 2.1 `npm test` 全部通过
- [x] 2.2 `E2E_LIGHT=1 npm run e2e` 通过，报告主网请求数和字节，与改动前（42 次、121 KB）对比
- [x] 2.3 观察 2 分钟：常驻请求约每分钟 21 个，降级等级为 0，球场动作节奏正常
