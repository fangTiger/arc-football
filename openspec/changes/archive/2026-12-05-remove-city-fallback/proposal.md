# Change: 去掉城市的 2D 降级地图

## Why

2026-12-06 用户原话：“不要多做功能，我们不需要降级”，“我们尽量先做网页端”。第二期做的 2D 降级地图（SVG 场所列表）不在核心玩法里，删掉以后城市只保留 3D 一种形态，后续每个场所也不必再维护两套表现。

## What Changes

- **BREAKING（仅限尚未上线的功能）** 删除 2D 降级地图：
  - 删除 `src/scenes/city-lite.js` 和 `city-lite.css`；
  - 删除 `src/place/quality.js` 里的 `wantsLite` 判定，以及 `?lite`、`prefers-reduced-motion`、低帧率三种触发；
  - 删除 `src/main.js` 里的运行期切换逻辑。
- 浏览器不支持 WebGL2 时，`?place=map` 和场所路由显示一句提示“需要支持 WebGL2 的浏览器”，不提供替代界面。球场的现有行为不变。
- `prefers-reduced-motion` 只保留已有的效果：钟楼只更新数字、不做闪烁；不再切换地图形态。
- 画质档位（高、中、低，按帧率自动降一档）保持不变。这是球场原有的渲染画质机制，不是另一套界面。
- 同步删除相关单测、e2e 用例、2D 文案和体积检查项。

## Capabilities

### Modified Capabilities
- `city-map`：删除「画质档位与 2D 降级」，改为「画质档位」（只有三档渲染画质和绘制预算）。

## Impact

- 代码：`src/main.js`、`src/place/quality.js`、`src/scenes/city-lite.*`、`src/world/catalog.js` 或 `i18n-city.js` 中的 2D 文案、`tools/check-bundle.mjs`、`tests/e2e-city.mjs`、相关单测。
- 体积：少一个分块（约 7.9 KB gzip）。
- 不影响：球场、地图 3D、场所室内、旧链接。
