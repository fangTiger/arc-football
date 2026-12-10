# Change: 外景氛围车流与行人

## Why
用户希望城市外景更有生活气息，在街道上加入适当的车流和行人，纯粹作为氛围。

## What Changes
- 氛围车流：主干道与次干道上成串行驶的车辆，车头白光、车尾红光，沿路网双向流动、路口自然转向或消失再生；远看是流动光带，拉近能看出车身（低模、多种颜色，含少量红色的士与双层巴士）。实例化合批，位置在 GPU 上计算，恒定密度。对岸沿岸道路和跨链桥引桥也有车灯。
- 行人：镜头拉近到街区尺度时，人行道、市集、广场和场所门口出现实例化低模行人（走路、站立聊天、少量结伴），衣着颜色多样，市集行人与车辆在斑马线错峰，场所入口安排 4–10 人并提供暖色铺装或灯池，离远隐藏；随近景细节按需加载，低档不加载。
- 跨链桥现有车辆与其他场所不变；默认总览构图、交互不变。

## Impact
- Affected specs: city-map
- Affected code: 新增 src/world/ambient-traffic.js、src/world/pedestrians.js（按需加载），src/world/city.js、src/world/street-detail.js、src/scenes/city.js
