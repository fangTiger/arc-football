# 更换城市首屏主视觉

## Why

用用户提供的夜城插画呈现启动画面。插画和实时城市各自保留适合的取景，通过首帧后的淡出完成交接。

## What Changes

- 用全屏插画和同源模糊占位替换城市截图，提供 1440 和 2560 像素宽的 WebP。
- 保留左上品牌和左下启动进度。加载期间插画缓慢推近，遵从减少动态效果偏好。
- 等实际路由的首帧绘制后再交接。加载失败保留插画和错误提示，无 WebGL2 的城市路由显示原有提示。
- 移除旧截图工具和海报，继续使用原有链接预览图。

## Impact

- 规范涉及 `city-map` 和 `brand-identity`。
- 实现涉及 `index.html`、`tools/boot-art.mjs`、`tools/check-bundle.mjs`、`public/` 和 `tests/e2e-city.mjs`。
