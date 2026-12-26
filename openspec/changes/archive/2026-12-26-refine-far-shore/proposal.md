# Change: 对岸城市与跨链桥对岸重新设计

## Why
用户看过整城第一版后认可整体基调，但指出两处问题：跨链桥场所的对岸不合理（一座船形小岛，楼像摆在甲板上，桥面直接撞上去），总览里海对面的城市与本岸不协调（街面没有灯、窗灯像金色碎片、四座塔孤零零立着）。

## What Changes
- 总览对岸：沿海大道、街道和坡道补上路灯，光照图和车流覆盖对岸；窗灯亮度收回到与本岸一致；四座塔四周的楼按距离逐级升高；塔身灯带调柔。
- 跨链桥场所底图：去掉船形小岛，改为左右伸出画面的连续海岸，有堤岸、滨海路灯、行道树，桥接入城市大道；楼群由岸边到远处逐层升高，天际线上方留出天空。
- 不改变：本岸画面、整体色调、默认镜头、场所位置、车辆与交易规则。低档和素材未就绪时，跨链桥仍显示原来的简化画面。

## Impact
- Affected specs: city-map、venue-bridge、venue-kit
- Affected code: `src/world/harbour.js`、`src/world/city.js`、`src/world/skyline/`、`tools/venue-plate/venues/bridge.py`、`public/assets/venue/plate/bridge*`
