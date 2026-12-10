# Design: 放映厅（当前设计）

## 媒体来源
- 片目 `src/cinema/catalog.js` 按“栏目 → 季 → 集”组织；每集有短名 `slug`（用于 `?ep=` 深链与测试）和媒体目录名 `media`（默认等于短名；第 13、15、16 集分别为 `ep13-launch`、`ep15-assets`、`ep16-cards`）。
- 媒体配置 `src/cinema/media-config.js`：根地址优先级为 E2E 夹具 `__cityE2E.cinema.mediaBase` > 构建变量 `VITE_CINEMA_MEDIA_BASE`（显式空字符串表示关闭）> 默认 `https://video.captain-dock.xyz/night-school`。`cinemaEnabled()` 统一判断是否挂放映入口（体育场、各场所讲解入口）。
- 地址拼接：`<根地址>/<media>/<media>.{mp4,jpg,zh.vtt,en.vtt}`。成片存放在 Cloudflare R2 桶 `night-school-web`，自定义域名提供，CORS 允许任意来源 GET/HEAD，缓存一年 immutable；替换某集时换文件名，不同名覆盖（见 `video/night-school/README.md`）。
- 夜校第 1–16 集为已上映，时长按成片实测。

## 离线测试
- 离线 E2E 默认注入空媒体地址，保证不访问公网；播放用例用同源路径 `/cinema-fixture/<目录>/<目录>.*`，由 ffmpeg 在测试时临时生成样片，媒体文件不进仓库。
