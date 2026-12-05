## 1. 阶段 A：逻辑

- [x] 1.1 `src/city/registry.js` 增加只读的 `roles` 表（TokenMessengerV2、MessageTransmitterV2、GatewayWallet、GatewayMinter 的主网地址），不进入 L0 查询
- [x] 1.2 `src/venue/mint/rules.js`：reducer（动作映射、去重、净发行、minter 编号、曲线采样），用 fixtures 写单测和 replay 对拍
- [x] 1.3 `src/venue/mint/reasons.js`：按 receipt 日志的合约地址判定原因，后台队列（每 6 秒最多 1 次，令牌桶 `receipt`）、缓存 500 条；写单测（假 receipt）
- [x] 1.4 班次 10 分钟和班次报表（`drawVenueReport` 主视觉、指标）；写单测（空班次、跨班次）
- [x] 1.5 回填配置：USDC、EURC 的 Mint 和 Burn，10 分钟，60 KB；回填事件不播放动画；写单测

## 2. 阶段 B：场景与接入

- [x] 2.1 `src/venue/mint/scene.js`：从原型移植造币车间，按 design D5 提升真实感（实时阴影、PBR 金属、砖墙法线、湿地面、蒸汽），复用 scene-kit
- [x] 2.2 HUD：记分牌、流水、跑马灯、详情卡（含证据日志与映射公式）、净发行曲线
- [x] 2.3 声音：底噪、冲压、熔炉、汽笛，交叉淡化
- [x] 2.4 地图外观：招牌和发光烟囱；造币厂状态改为 `live`，registry 接到真实场所
- [x] 2.5 中英文案、`__debug.venue('mint')`

## 3. 阶段 C：验收

- [x] 3.1 e2e-city 离线用例：进入造币厂、mock 一次铸造和一次销毁、详情卡字段、换班报表、Esc 返回、预算
- [x] 3.2 主网轻量：`E2E_LIGHT=1 npm run e2e` 增加“进入造币厂 30 秒”用例，回填请求 ≤6 次、≤60 KB
- [x] 3.3 体积：造币厂分块 ≤80 KB gzip，首包不变；写 notes.md 并严格校验
