# Change: 放映厅上映《下课以后》第 3 集《收到了吗？》

## Why
12-11 用户要求“做完直接加到放映厅”，第 3 集沿用。第 3 集《收到了吗？》/ "No Backsies" 已出中英两版成片（含片尾约 81 秒），放映厅版不烧字幕。

## What Changes
- 片目：《下课以后》第一季新增第 3 集，短名与媒体目录 `after-class-ep03-stamp`，分语言配音，对应场所钟楼（`clock`），标签 `transactions`，已上映，上映日期 2026-12-12（成为外观巨屏的最新一集）。
- 媒体文件（不进仓库）上传到媒体根地址下的 `after-class-ep03-stamp/`：`.{zh,en}.mp4`、`.{zh,en}.vtt`、`.{zh,en}.jpg`。
- 只改清单数据，不改代码逻辑。

## Impact
- Affected specs: `venue-cinema`（已上映集数）
- Affected code: `src/cinema/catalog.js`；测试 `tests/cinema.test.mjs`、`tests/city-intro-copy.test.mjs`（共 19 集）、`tests/e2e-city-cinema.mjs`
