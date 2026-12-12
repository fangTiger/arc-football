# Change: 放映厅上映《下课以后》第 4 集《这次一定——》

## Why
12-11 用户要求“做完直接加到放映厅”，第 4 集沿用。第 4 集《这次一定——》/ "New Name, Who Dis?" 已出中英两版成片（含片尾中文 70.5 秒、英文 67.9 秒），放映厅版不烧字幕。

## What Changes
- 片目：《下课以后》第一季新增第 4 集，短名与媒体目录 `after-class-ep04-rename`，分语言配音，对应场所发射台（`launchpad`），标签 `security`，已上映，上映日期 2026-12-12（排在第 3 集之后，成为外观巨屏的最新一集）。
- 媒体文件（不进仓库）上传到媒体根地址下的 `after-class-ep04-rename/`：`.{zh,en}.mp4`、`.{zh,en}.vtt`、`.{zh,en}.jpg`。
- 只改清单数据，不改代码逻辑。

## Impact
- Affected specs: `venue-cinema`（已上映集数）
- Affected code: `src/cinema/catalog.js`；测试 `tests/cinema.test.mjs`、`tests/city-intro-copy.test.mjs`（共 20 集）、`tests/e2e-city-cinema.mjs`
