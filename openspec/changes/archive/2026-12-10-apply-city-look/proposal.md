# Change: 城市外景整体定调（预设 F）

## Why
用户要求外景“整体给人的感觉要有质感、很精致”，而非只堆细节。经过 A–F 六版定调概念，用户选定 F：第一眼是暖金色的不夜城，细看有高级的玻璃质感。

## What Changes
- 金色主动脉：体育场放射路、滨海大道、金融区大道为最亮的连续暖金光带，次干道中等，支路暗；路灯在路面形成柔和光带。
- 视觉焦点：体育场、金融核心、海旁、跨链桥四处有不抬黑位的加法光晕，安静街区沉下去，明暗有主次。
- 材质：金融区高楼群/玻璃塔楼为干净的深蓝黑并带夜景环境反射（程序化夜景环境图）；大面积普通低中层房屋与屋顶保持原暖中性深棕灰。
- 天空地平线淡粉紫暖光与城市光呼应；海面深蓝带倒影；总览中氛围车灯降低存在感。
- 默认总览闲置时镜头极慢漂移，用户一操作立即停止。
- 删除概念期的 ?look 预设切换，只保留 F 为默认；体育场与场所室内不受影响；低档简化光晕与反射。

## Impact
- Affected specs: city-map
- Affected code: 新增 src/world/look.js；src/render/engine.js、src/place/transition.js、src/venue/transition.js、src/scenes/city.js、src/world/{city,controls,facade,world}.js
