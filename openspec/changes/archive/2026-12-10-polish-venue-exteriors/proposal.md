# Change: 外景细节第三批——场所外观精致度统一

## Why
外景已定调 F，屋顶、楼冠、公园、彩色点缀已上线。各场所地图外观精致度不一：放映厅、交易所、跨链桥等做过升级，而邮局等仍是方盒加平面招牌，与精致的室内差距大。

## What Changes
- 先对全部有地图外观的场所做一次外观盘点（同一取景的近景截图与打分），列出精致度明显偏低的场所。
- 本批把偏低的场所外观提升到与放映厅/交易所同一水准：立面线脚与分层、门廊/入口雨棚、橱窗内透暖光与剪影陈设、招牌灯箱的边框与灯管质感、门前铺装与光池、屋顶轮廓；每个场所保留自己的辨识主题，色调服从 F。
- 远景走现有外观 LOD；不改变场所位置、标注、点击与介绍卡行为。

## Impact
- Affected specs: city-map
- Affected code: src/world/places.js、src/world/exteriors.js、各 src/venue/<id>/exterior.js、tools/check-bundle.mjs
