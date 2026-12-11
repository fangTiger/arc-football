## 1. 实现
- [x] 1.1 `catalog.js`：`episode()` 支持 `dub` 与按语言的 `seconds`；`mediaUrls(ep, base, language)` 对分语言配音的集返回同语言的视频、封面和单条字幕（另一语言为 null）；新增《下课以后》第一季第 1 集
- [x] 1.2 `ui.js`：`duration(ep)` 支持按语言时长；`createMovie` 的字幕轨在没有地址时不设 src
- [x] 1.3 `screening.js`、`player.js`：设置字幕轨地址时跳过 null；分语言配音的集字幕选项只保留视频语言；放映中切语言不换片
- [x] 1.4 `poster.js`：`lesson()` 按栏目输出“第 N 课 / LESSON NN”或“第 N 集 / EP. NN”；封面按语言取地址（缓存按语言区分）
- [x] 1.5 单测：分语言配音的媒体地址、按语言时长、集号文案、片目结构
- [x] 1.6 E2E：放映厅里能看到并选中《下课以后》第 1 集，未点播放不请求视频
## 2. 媒体
- [x] 2.1 生成网站版文件（mp4、vtt、jpg，中英各一套）并上传到媒体根地址 `after-class-ep01-here/`
## 3. 验收与归档
- [x] 3.1 `npm test`、`npm run build && node tools/check-bundle.mjs`、相关 E2E
- [x] 3.2 本地打开 `?place=cinema&ep=after-class-ep01-here` 中英界面各看一遍
- [x] 3.3 归档并同步 `openspec/specs/venue-cinema/`

## 备注
- 放映厅版视频不烧字幕（`video/after-class/tools/build-web.sh`，渲染 `--nosub`），字幕由放映厅文字层显示，避免和烧录字幕重叠；发 B 站、X、YouTube 的成片仍烧录字幕。
- 英文节目单只有 1 集时写 “1 episode”（新增 `cityNow_cinemaOne`）。
