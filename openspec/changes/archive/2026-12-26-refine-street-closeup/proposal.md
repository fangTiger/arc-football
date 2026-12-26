# Change: 漫游街面近景

## Why
漫游时离镜头最近的几样东西最假：路沿是一条纯色带子，草坪是带网格的荧光绿，尾灯在地上晕成一大团红，树是黑影。

## What Changes
- 路缘石改为九十厘米一块的花岗岩，有接缝、磨白的棱边和积灰。
- 草坪、花坛和路边草地换成有疏密、受街灯照亮的真草色；雪天花坛同样积雪。
- 行道树由街灯照亮，叶片深浅不一。
- 座驾尾灯的红光收小，透出沥青颗粒。
- 旧路面的路肩不再盖住场所门前的铺地；钟楼圆形广场由近黑改为石板。
- 低空飞行时新旧屋顶设备在同一高度交接，屋顶设备与楼体用同一种夜雾颜色。

## Impact
- Affected specs: roam-streets
- Affected code: `src/world/roam/streets/`（materials、realism、index、placement）、`src/world/roam/asphalt.js`、`src/world/skyline/roofs.js`、`src/world/skyline/index.js`
