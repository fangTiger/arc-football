# Change: 写实素材瘦身

## Why
写实化之后，街景、室内和比赛素材共约 83 MB，首次进入漫游要下载约 54 MB。其中路缘距离图用 PNG 存放，网格和模型是未压缩的二进制，线上也不会自动压缩，存在大量可以无损去掉的体积。

## What Changes
- 路缘距离图、店内光照图和叶簇贴图改为无损 WebP，逐像素相同。
- 地面光照图由 JPEG 改为高质量 WebP。
- 网格、模型和底图几何改用打包格式 `.pack`：先做网格编码再 gzip，读取时还原成逐字节相同的原文件。
- 新增打包工具 `tools/pack-assets.mjs`，可打包、还原和校验。
- 街景素材上限由 60 MB 收紧到 35 MB。
- 不改音乐、人物贴图和室内底图：它们已是有损压缩，再压会损失画质或音质。

## Impact
- Affected specs: roam-streets
- Affected code: `src/world/unpack.js`、`src/world/people-kit.js`、`src/world/night-market.js`、`src/world/roam/vehicle.js`、`src/world/roam/streets/`、`src/venue/realism/`、`tools/`、`public/assets/`
