# Change: 金融区写实街景

## Why

漫游中的楼体是方盒加着色器，店面是平面贴图，近看缺少真实的街道质感。用户已确认样景的画风，并决定先在金融区落地，定稿后再铺到全城。

## What Changes

- 漫游进入金融区时显示写实街景：带窗洞和阳台的楼体、可看进去的简约店铺、路灯、招牌、行道树和停靠车辆。
- 新增 Blender 零件库和布局导出工具，产出放在 `public/assets/street/`，进入漫游后按需加载。
- 新增金融区地面光照图，提高该区的路面反射分辨率。
- 六个金融区场所的外墙材质、门前铺装和灯光与新街景对齐，造型和入口不变。
- 漫游中的方块行人换成写实真人，近处也显示；街上的车辆换成五款带贴图的车模，方盒子车身不再出现。
- 漫游期间，全城场所的平涂外墙、门前铺地和圆球树改用写实画法，退出漫游后还原。
- 放宽城市地图“不得加载外部模型”的限制，允许漫游加载同源街景模型。俯瞰和首页的限制不变。
- 性能只以用户的 M1 Max 为验收机器。其他设备沿用现有画面和自动降级。

楼体位置、尺寸、高度、道路、碰撞、驾驶手感和链上数据来源均不改变。

## Impact

- Affected specs: 新增 `roam-streets`；修改 `city-map`（3D 城市地图、漫游按需加载与性能）
- Affected code: 新增 `src/world/roam/streets/`、`tools/street-kit/`、`public/assets/street/`；修改 `src/world/roam/index.js`、`shops.js`、`reflection.js`、`asphalt.js`、`src/scenes/city.js`、`src/world/cbd.js`、`ambient-traffic.js`、`pedestrians.js`、`landmark-frontage.js`、`src/venue/cinema/exterior.js`、`CREDITS.md`
- 设计文档：`docs/plans/2026-12-25-finance-street-realism-design.md`
