# Change: 放映厅媒体地址加版本号

## Why
《下课以后》四集换新画面后同名覆盖上传到 R2，但浏览器仍缓存旧封面（第 2–4 集旧封面写死成第 1 集《到！》），节目单一直显示旧图。

## What Changes
- 清单每集可带 `rev`，有版本号时视频、字幕、封面地址加 `?v=<rev>`
- 《下课以后》第 1–4 集设为 `2026-12-13`
- R2 上这四集文件补 `Cache-Control: public, max-age=3600`

## Impact
- Affected specs: venue-cinema
- Affected code: src/cinema/catalog.js, tests/cinema.test.mjs
