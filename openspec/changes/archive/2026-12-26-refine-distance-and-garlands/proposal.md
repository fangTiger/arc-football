# Change: 漫游远处楼墙与节日彩带

## Why
漫游时远处的楼只剩亮窗，墙面是一片平色；节日彩带近看是实心绿带，缎带悬在半空，没有挂在灯杆上。

## What Changes
- 远处楼墙补上熄灯的窗、窗台、壁柱和雨渍，写字楼补上楼板与立柱；越远墙面越亮，隔着夜雾仍分得出层次。
- 街道彩带改为松针质感，灯泡缩小加密；灯杆缎带改为细缎带、松枝和蝴蝶结。
- 彩带、缎带和节日灯杆统一到漫游路灯的立杆位置；场所用地等没有灯杆的地方不再挂装饰。
- 场所门楣的绿色横梁改为垂弧松枝。

## Impact
- Affected specs: roam-streets、season-xmas
- Affected code: `src/world/roam/streets/far.js`、`src/world/skyline/surface.js`、`src/season/xmas/`（light-geometry、lights、city-dress、city-dress-landmarks）
