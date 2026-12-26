# Change: 俯瞰时的普通楼房

## Why
夜市重做后，周围的普通楼房成了最弱的一处：方盒子、平涂屋顶、墙面只有横条。用户同意给它们加上屋顶设备、女儿墙和墙面层次。

## What Changes
- 屋顶：立体檐口与女儿墙，楼梯间、水箱、空调机组、风管、天窗、天线和少量屋顶花园；同类零件合批，只画镜头附近、画面内的，远处换成方块。
- 墙面：暗窗玻璃、窗台、窗楣、墙角石、壁柱、腰线、阳台、窗机、檐下阴影和雨渍；每栋楼按位置取一种样式和墙色。
- 首层：一间间店面，有柱子、窗棂和明暗不同的橱窗，不再是一片白。
- 俯瞰时更早换成按真实尺寸排布的窗灯，不会出现被楼板切掉一半的窗。
- 只在桌面高档的俯瞰层生效，手机、低档和漫游贴地画面不变。

## Impact
- Affected specs: city-map
- Affected code: `src/world/skyline/roofs.js`（新增）、`src/world/skyline/walls.js`（新增）、`src/world/skyline/surface.js`、`src/world/skyline/index.js`
