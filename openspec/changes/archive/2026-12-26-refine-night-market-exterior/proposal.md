# Change: 夜市外景重做与分区灯色

## Why
用户希望灯光多一些色彩、更有层次，并认可了分区配色。配色分开后，夜市外景成了最弱的一处：横梁是黑方条，广场空，摊位像积木。

## What Changes
- 街灯按整条街分色：主干道保持琥珀，河岸和运河偏蓝，金融区冷白，市集粉、橙、青交替，其余小街约三成白光。
- 修正街灯光斑图南北颠倒的旧错误。
- 夜市外景改用离线烘焙的模型：钢桁架牌楼、四种布篷摊位、灯串和带灯光的广场铺地。只在桌面画质下加载，读取完成前和手机上沿用原模型。
- 夜市里增加站在摊前的顾客，漫游走近时换成真人。
- 构建时去掉着色器里的整行注释，减少下载量。

## Impact
- Affected specs: city-map
- Affected code: `src/world/world.js`、`src/world/facade.js`、`src/world/skyline/glow.js`、`src/world/night-market.js`、`src/scenes/city.js`、`tools/street-kit/blender/market*.py`、`vite.config.js`
