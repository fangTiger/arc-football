# Change: 电脑上不再出现旧画面

## Why
写实画面已铺满全站，但旧画面仍会露出：连续卡顿几秒后，室内、比赛场和城市会退回旧版，且恢复流畅后不再回来；网速慢时，进场所会先看到旧版再切换。用户因此以为场所没有更新。

## What Changes
- **BREAKING** 电脑掉帧时只降清晰度，删除各处“低档退回旧画面”的机制和低密度城市重建。
- 降档由中到低需连续卡顿 10 秒；恢复流畅后逐级回升，等待时间逐次加倍。
- 写实素材未就绪时，进场镜头停在门口，直达链接继续显示加载画面，最多等 8 秒。
- 体育场首次进场，写实层就绪前隐藏原有球员和观众。
- 旧场景的几何仍是点击、行情屏、人物走位和底图投射的骨架，予以保留；手机和素材加载失败时仍显示它。

## Impact
- Affected specs: city-map、roam-streets、venue-kit、stadium-render
- Affected code: `src/render/quality.js`、`src/render/engine.js`、`src/render/match/index.js`、`src/venue/realism/index.js`、`src/venue/define.js`、`src/venue/transition.js`、`src/world/skyline/index.js`、`src/world/roam/streets/index.js`、`src/scenes/`、`src/minigames/sorter/scene.js`
