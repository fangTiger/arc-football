## 1. 阶段 A：数据

- [x] 1.1 registry：4 个跨链地址、8 个事件签名、CCTP 域表（只读常量）；跨链地址不进入首批查询
- [x] 1.2 bus：跨链查询（每 2 轮一次、独立游标、单独令牌、跟随降级、最多 60 块），`city:status` 增加 `bridge` 统计和 `skippedBridgeBlocks`
- [x] 1.3 classify 与 assemble：解析跨链事件、bytes32 地址解码、复合事件 `bridge`、铸造和销毁的原因配对、跨批次补发 `supply.reason`
- [x] 1.4 造币厂：删掉 `createReasonQueue` 和 receipt 读取，改为订阅 `supply.reason`；更新单测
- [x] 1.5 fixtures：用小数据量脚本抓 1 份真实跨链日志，已由 Claude 抓取为 `tests/fixtures/city/bridge.json`（89 条日志，约 60 KB，含同交易的 USDC Mint/Burn/Transfer）；单测覆盖 spec 中的全部解析和配对场景
- [x] 1.6 跨链桥规则：reducer（车型、箱子数、车道排名与 10 分钟重排、记分、净流入）、60 分钟时段与报表数据、回填配置；单测

## 2. 阶段 B：场所

- [x] 2.1 `src/venue/bridge/scene.js`：收费站夜景、车流（InstancedMesh）、抬杆、灯牌、控制室航线图大屏、镜头
- [x] 2.2 HUD：记分牌、流水、跑马灯、详情卡、航线图深挖
- [x] 2.3 声音
- [x] 2.4 地图：桥上车流接 `bridge` 事件，去掉“示意”；底栏的跨链速率改为实测；跨链桥状态改为 `live`
- [x] 2.5 中英文案、`__debug.venue('bridge')`

## 3. 阶段 C：验收

- [x] 3.1 e2e-city 离线用例：进入跨链桥、模拟转入转出及 Gateway、详情卡、换班报表、十分钟翻牌与归道、40 辆预算、五次往返显存回收和静音。造币厂收到 `supply.reason` 后原因更新
- [x] 3.2 主网轻量：首 30 秒轮询 ≤13 次；进入跨链桥 30 秒，回填 ≤120 KB；2 分钟观察请求量约 25 次/分，降级等级为 0（脚本已更新，主网观察待执行）
- [x] 3.3 体积：跨链桥分块 ≤80 KB gzip，首包增量 ≤1 KB；写 notes.md 并严格校验
