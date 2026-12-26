# Change: 中心区写实街景

## Why
点“漫游”后的第一眼就在体育场外的中心区，而这里仍是“城区以外”的简化画面：楼面是平的，店铺没有纵深，没有路灯、行人和停放车辆。金融区、市集、市政区做得再好，用户最先看到的仍是旧画面。

## What Changes
- 新增第四个写实街景城区“中心区”：以体育场为中心、半径 380 米，与另外三个城区互不重叠，共用同一套零件、光照、行人和车辆。
- 体育场广场保持原样，外缘与环路之间铺人行道，街景的楼、树、灯都避开广场。
- 修复：漫游街景接管渲染钩子时没有调用原钩子，导致俯瞰写实层的树冠和着色留在街面上。

## Impact
- Affected specs: roam-streets
- Affected code: `tools/street-kit/layout.mjs`、`tools/street-kit/blender/ground.py`、`src/world/roam/streets/`、`public/assets/street/mid/`
- 素材约增加 6 MB，点击漫游后才下载；街景素材总量仍在 45 MB 以内
- 用户已授权持续推进，不再单独等待批准
