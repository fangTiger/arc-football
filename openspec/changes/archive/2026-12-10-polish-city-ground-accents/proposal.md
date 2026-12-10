# Change: 外景细节第二批——公园与地面、彩色灯光点缀

## Why
风格 F 和屋顶楼冠已上线。总览中仍有几块纯黑的大面积区域（如金融区左侧），像画面空洞；全城灯光几乎全是暖黄，“不夜城”缺少少量彩色点缀。

## What Changes
- 公园与地面：把总览中纯黑的大块空地/绿地做成夜间公园——草坪暗绿、园路暖色路灯串、零散树冠、小广场灯池、水池倒影；其他街区空地加地面材质（铺装/停车场/球场等）与零星灯光，不再是黑洞。
- 彩色灯光点缀：金融区挑 3–5 栋塔楼加竖向 LED 灯带或缓慢变色的楼体灯光，市集区补少量霓虹招牌色块；对岸少量冠顶彩灯呼应；整体仍以暖金为主，彩色是点缀，不过曝、不花哨。
- 默认总览构图、交互不变；低档简化。

## Impact
- Affected specs: city-map
- Affected code: src/world/world.js、city.js、cbd.js、facade.js、look.js、harbour.js、street-style.js，可能新增 src/world/parks.js
