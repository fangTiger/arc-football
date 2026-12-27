# Change: 加快首屏和进入漫游的速度

## Why
首屏约 4.7 秒，不论网速快慢都差不多，时间花在页面现场计算；进入漫游要先下完五个街区共 29 MB，20 Mbps 下约 16 秒，之后还要卡约 3 秒解码贴图。

## What Changes
- 路缘距离图去掉着色器用不到的数值，8.8 MB 减到 4.8 MB，画面不变
- 写实贴图改在后台线程解码
- 进入漫游只等中心区和外城的地面图，其余三个城区进入后再补，补好前由外城的图顶替
- 鼠标停在漫游按钮上时先开始下载
- 首屏等写实层、天气和节日外景到齐再画第一帧，着色器只编译一遍；路面图集改在后台线程绘制；灯饰、路网和水面的计算改用等价但更快的写法

## Impact
- Affected specs: roam-streets, city-map
- Affected code: src/world/bitmap.js、src/world/road-atlas.js、src/world/road-surface.js、src/world/world.js、src/world/road-topology.js、src/world/roam/streets/、src/season/xmas/light-geometry.js、src/scenes/city.js、tools/street-kit/slim-kerb.mjs
