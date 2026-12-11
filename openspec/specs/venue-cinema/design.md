# Design: 放映厅（当前设计）

## 媒体来源
- 片目 `src/cinema/catalog.js` 按“栏目 → 季 → 集”组织；每集有短名 `slug`（用于 `?ep=` 深链与测试）和媒体目录名 `media`（默认等于短名；第 13、15、16 集分别为 `ep13-launch`、`ep15-assets`、`ep16-cards`）。
- 媒体配置 `src/cinema/media-config.js`：根地址优先级为 E2E 夹具 `__cityE2E.cinema.mediaBase` > 构建变量 `VITE_CINEMA_MEDIA_BASE`（显式空字符串表示关闭）> 默认 `https://video.captain-dock.xyz/night-school`。`cinemaEnabled()` 统一判断是否挂放映入口（体育场、各场所讲解入口）。
- 地址拼接：`<根地址>/<media>/<media>.{mp4,jpg,zh.vtt,en.vtt}`。成片存放在 Cloudflare R2 桶 `night-school-web`，自定义域名提供，CORS 允许任意来源 GET/HEAD，缓存一年 immutable；替换某集时换文件名，不同名覆盖（见 `video/night-school/README.md`）。
- 夜校第 1–16 集为已上映，时长按成片实测。

## 离线测试
- 离线 E2E 默认注入空媒体地址，保证不访问公网；播放用例用同源路径 `/cinema-fixture/<目录>/<目录>.*`，由 ffmpeg 在测试时临时生成样片，媒体文件不进仓库。

## 暖场主持（U 老师与小 402）

台口两侧的立牌由平面贴图、两层底座、地面光斑和名牌组成，按角色各放进一个 Group 统一移动。未放映时两人错开节奏做呼吸缩放、轻摇和每隔 4–7 秒的小跳或挥手；选片时朝巨幕侧倾并换成笑脸约 1.2 秒，表情帧按角色和语言缓存，只在切换时换贴图。放映状态复用机位过渡的 `framing`（0→1 约 0.85 秒）：立牌组随之向台口外侧滑出、下沉并按 `1 - framing` 淡出，`framing ≥ 0.98` 后不再渲染；退出放映时反向回台并小跳。底座材质从台口共享的 trim/bronze 克隆，淡出不影响其他陈设。暂停、展开节目单和上一集/下一集都不结束放映，因此主持保持退场；选中别的集或按 Esc 结束放映后回台。减少动态效果时不做动作，直接隐藏与显示。调试信息 `__debug.cinema().hosts` 返回 stage / leaving / hidden / returning。
