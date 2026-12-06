# Change: 首页切换到城市地图（不夜城收官）

## Why

设计文档 §6.2 约定：开放场所达到 6 个以上、地图 e2e 稳定后，首页从体育场切换到地图（方案 B）。除体育场外，现在已开放 10 个场所：造币厂、跨链桥、灯塔、售货机巷、汇兑所、金库、夜市、钥匙铺、金店、公寓楼。离线 e2e 和主网轻量验收都已稳定，条件满足。

## What Changes

- `/`（没有任何参数，或只有 `lang`、`net`）默认进入地图，**BREAKING**（首页行为变化）。
- 旧链接仍直达体育场：带 `addr`、`at`、`view`、`tv`、`capture` 任一参数且没有 `place` 的链接，行为与之前完全一致。
- 上次离开时停留在体育场的用户，下次打开 `/` 直接进体育场。偏好只存一个 UI 键（localStorage `arc.home`，取值 `stadium` 或 `map`），不存任何链上数据。
- 窄屏（视口宽度 <768 px）的 `/` 仍进体育场：手机端的城市体验暂缓，不在本期范围。
- 地图上提供“直接看球”按钮，进入体育场。
- 首页为地图时，体育场的地址写成 `?place=stadium`，地图写成 `/`；旧的 `?place=map` 链接照常可用。
- Esc 层级的最后一层“返回城市”在体育场内启用（没有任何弹层时才生效）。
- 可回滚：配置项 `HOME_PLACE`（`'map'` 或 `'stadium'`），设为 `'stadium'` 即恢复旧行为。

## Capabilities

### Modified Capabilities
- `place-routing`：「旧链接兼容」改为区分首页与旧参数；新增「首页选择」。

## Impact

- 代码：`src/place/router.js`、`src/config.js`（`HOME_PLACE`）、`src/main.js`（首屏场景、偏好、Esc）、地图 HUD（“直接看球”按钮）。
- 测试：`tests/e2e.mjs` 与 `tests/e2e-city.mjs` 里依赖 `/` 等于体育场的用例改为显式 `?place=stadium`，或依赖旧参数；新增首页选择用例。
- 网络：首屏改为地图后，首屏请求就是城市总线的常驻请求（与在地图上一致），不新增请求类型。
