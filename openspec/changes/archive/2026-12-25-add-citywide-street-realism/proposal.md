# Change: 写实街景铺到其余城区

## Why

写实街景目前只覆盖金融区。驶出范围后，画面立刻变回平涂楼体和方块店面，落差明显。用户的目标是整座城市达到同一水平，并已同意持续推进、不逐步确认。

## What Changes

- 街景按城区拆分：市集区、市政区各有自己的街景计划、地面光照图和路缘，与金融区共用零件库、材质、行人和车辆。
- 三个城区的数据在进入漫游时一起读取，近景零件只在镜头附近生成，地面光照随城区切换。
- 城区以外的普通楼改用写实远景楼面，全城不再出现平涂蓝色楼体。
- 市集区以低矮店屋为主，店铺更密；市政区楼体较疏，以石材楼面为主。
- 其余场所的外墙沿用石块分缝、污迹和贴墙灯光的写法，造型和入口不变。

楼体位置、尺寸、道路、链上数据来源和总览画面均不改变。室内不在本次范围内。

## Impact

- Affected specs: `roam-streets`
- Affected code: `src/world/roam/streets/`、`tools/street-kit/`、`public/assets/street/`、`tools/check-bundle.mjs`、`tests/roam-*.test.mjs`、`tests/e2e-city-streets.mjs`
