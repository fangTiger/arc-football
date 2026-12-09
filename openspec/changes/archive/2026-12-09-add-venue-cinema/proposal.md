# Change: 新场所“放映厅”——Arc 夜校等视频的集中展示与场所内入口

## Why
用户 12-09 定下“Arc 夜校”16 集科普视频（另一台电脑制作），以及姊妹连载“下课以后”。用户要求先把网站模块做好，并设计视频多了以后如何直观展示、且不妨碍以后新增分类。设计见 `docs/plans/2026-12-09-cinema-venue-design.md`，内容依据 `docs/plans/2026-12-09-arc-explainer-videos-design.md` §3、§6。

## What Changes
- 新场所 `cinema`（放映厅 / Screening Room），放在市政区：地图外观、室内放映教室（黑板墙、投影幕布、座椅，U 老师与小 402 立牌）。
- 节目单面板：栏目页签（由清单生成）→ 按季分组的 16:9 海报墙；场所筛选、标题搜索（集数多于 12 时）、从第 1 集看起、本机“已看过”标记（只存浏览器本地）。
- 视频清单 `src/cinema/catalog.js`：栏目、季、集元数据；媒体文件按“根地址 + 短名 + 后缀”拼接，根地址由构建环境变量提供；状态 coming / released；视频、字幕、封面不进 git。
- 占位海报：无封面时用 Canvas 按夜校黑板样式生成（集号、标题、角色）。
- 播放层：点击才加载（preload=none + 海报），中英 WebVTT 字幕按界面语言默认，上一集 / 下一集，对应场所按钮，Esc 关闭；打开时暂停场所渲染。深链 `?place=cinema&ep=<短名>`。
- 嵌入各场所：地图介绍卡新增“夜校”行（第 N 集 · 标题，已上映可直接播放，未上映显示即将上映并可去放映厅）；场所 HUD 在有已上映集时显示“看讲解”按钮，在场所内打开同一播放层。
- 本期 16 集全部为即将上映，“下课以后”为空栏目显示敬请期待。

## Capabilities
### New Capabilities
- `venue-cinema`：放映厅场所、节目单、清单、播放层。
### Modified Capabilities
- `city-map`：市政区放映厅入口；场所介绍卡的夜校行。

## Impact
- 代码：`src/cinema/`（清单与播放层，供地图与场所共用）、`src/venue/cinema/`、`src/world/catalog.js`、`src/world/labels.js`、`src/venue/registry.js`、地图外观、中英文案、`tools/check-bundle.mjs` 分块预算。
- 网络：只有用户点击播放才请求视频和字幕；未配置媒体根地址时不发请求。
- 部署：新增构建环境变量（媒体根地址），未设置时全部按即将上映处理。
