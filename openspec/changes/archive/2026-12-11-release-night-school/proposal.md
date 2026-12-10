# Change: Arc 夜校 16 集在放映厅正式上映

## Why
夜校 16 集网站版（mp4、封面、中英字幕）已发布到 Cloudflare R2（`https://video.captain-dock.xyz/night-school/<集目录>/<集目录>.*`），但放映厅仍按 `<根地址>/<短名>.mp4` 平铺取片、根地址只来自未配置的环境变量，且第 13、15、16 集短名与成片目录名不同，所以全站仍显示“即将上映”。

## What Changes
- 片目每集增加媒体目录名（默认等于短名；ep13 → `ep13-launch`、ep15 → `ep15-assets`、ep16 → `ep16-cards`），媒体地址改为 `<根地址>/<目录>/<目录>.{mp4,jpg,zh.vtt,en.vtt}`。
- 媒体根地址默认 `https://video.captain-dock.xyz/night-school`，构建环境变量 `VITE_CINEMA_MEDIA_BASE` 可覆盖；显式设为空字符串时全部回到“即将上映”且不发媒体请求。是否显示放映入口的判断统一到一个函数，不再在多处直接读环境变量。
- 16 集全部标为已上映，时长按成片实测更新。

## Impact
- Affected specs: venue-cinema
- Affected code: src/cinema/catalog.js、src/main.js、src/venue/define.js 及引用放映入口判断的位置、tests/cinema.test.mjs 等
