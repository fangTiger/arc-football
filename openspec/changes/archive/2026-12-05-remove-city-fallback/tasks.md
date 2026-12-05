## 1. 实现

- [x] 1.1 删除 `src/scenes/city-lite.js`、`city-lite.css` 和 `src/place/quality.js` 的 `wantsLite`，以及 `src/main.js` 里的 lite、fallback、低帧率切换逻辑
- [x] 1.2 没有 WebGL2 时，地图和场所路由显示“需要支持 WebGL2 的浏览器”（中英），球场行为不变
- [x] 1.3 删除 2D 文案、`check-bundle` 的 2D 体积项、e2e-city 和单测里的 2D 用例；改为“减少动态效果仍加载 3D”和“无 WebGL2 显示提示”两个用例

## 2. 验收

- [x] 2.1 `npm test`、`npm run e2e:city` 全部通过，`npm run build` 不再产出 `city-lite` 分块
