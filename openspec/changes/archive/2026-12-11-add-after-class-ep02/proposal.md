# Change: 放映厅上映《下课以后》第 2 集《点一下就好》

## Why
12-11 用户：“做完直接加到放映厅吧”。第 2 集《点一下就好》/ "Just One Click" 已出中英两版成片（中文 84.4 秒、英文 85.9 秒），放映厅版不烧字幕。

## What Changes
- 片目：《下课以后》第一季新增第 2 集，短名与媒体目录 `after-class-ep02-click`，分语言配音，时长中文 84 秒、英文 86 秒，对应场所钥匙铺（`keys`），标签 `security`，已上映，上映日期 2026-12-11（同日上映排在后面，成为外观巨屏的最新一集）。
- 媒体文件（不进仓库）已上传到媒体根地址下的 `after-class-ep02-click/`：`.{zh,en}.mp4`、`.{zh,en}.vtt`、`.{zh,en}.jpg`。
- 只改清单数据，不改代码逻辑。

## Impact
- Affected specs: `venue-cinema`（已上映集数）
- Affected code: `src/cinema/catalog.js`；测试 `tests/cinema.test.mjs`、`tests/city-intro-copy.test.mjs`（共 18 集）、`tests/e2e-city-cinema.mjs`
