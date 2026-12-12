## MODIFIED Requirements
### Requirement: 视频清单
系统 SHALL 用一份元数据清单按“栏目 → 季 → 集”组织视频。每集 SHALL 有短名、媒体目录名（默认与短名相同）、中英标题、按成片实测的时长、对应场所 id 和状态（即将上映 / 已上映）。视频、字幕、封面地址 SHALL 由媒体根地址加 `/<目录>/<目录>` 和固定后缀（`.mp4`、`.jpg`、`.zh.vtt`、`.en.vtt`）拼接。集 MAY 标记为分语言配音：这样的集按当前界面语言取 `<目录>.<语言>.mp4`、`<目录>.<语言>.jpg` 和唯一一条同语言字幕 `<目录>.<语言>.vtt`，时长 MAY 按语言分别记录。媒体根地址 SHALL 默认为 `https://video.captain-dock.xyz/night-school`，构建环境变量 `VITE_CINEMA_MEDIA_BASE` 可覆盖；媒体文件 MUST NOT 进入代码仓库。新增栏目或集 MUST 只需改清单数据。Arc 夜校第 1–16 集与《下课以后》第 1–4 集 SHALL 为已上映。

#### Scenario: 默认媒体地址
- **WHEN** 构建时没有设置 `VITE_CINEMA_MEDIA_BASE`
- **THEN** 夜校第 13 集的视频地址为 `https://video.captain-dock.xyz/night-school/ep13-launch/ep13-launch.mp4`，该集按已上映展示

#### Scenario: 分语言配音
- **WHEN** 英文界面下取《下课以后》第 1 集的媒体地址
- **THEN** 视频为 `https://video.captain-dock.xyz/night-school/after-class-ep01-here/after-class-ep01-here.en.mp4`，封面为同目录 `.en.jpg`，只有英文字幕 `.en.vtt`，时长显示 1:23

#### Scenario: 未配置媒体地址
- **WHEN** 构建时把 `VITE_CINEMA_MEDIA_BASE` 显式设为空字符串（不使用任何媒体地址）
- **THEN** 所有集按即将上映展示，不发出任何媒体请求

#### Scenario: 《下课以后》第 2 集
- **WHEN** 中文界面打开《下课以后》栏目
- **THEN** 第一季依次列出第 1 集《到！》和第 2 集《点一下就好》，第 2 集对应钥匙铺，时长显示 1:24，视频为 `after-class-ep02-click/after-class-ep02-click.zh.mp4`

#### Scenario: 《下课以后》第 3 集
- **WHEN** 英文界面打开《下课以后》栏目
- **THEN** 第一季第 3 集显示英文片名 "No Backsies"（中文界面为《收到了吗？》，中英片名各自本地化），对应钟楼，时长 1:21，视频为 `after-class-ep03-stamp/after-class-ep03-stamp.en.mp4`

#### Scenario: 《下课以后》第 4 集
- **WHEN** 中文界面打开《下课以后》栏目
- **THEN** 第一季第 4 集显示《这次一定——》（英文界面为 "New Name, Who Dis?"，中英片名各自本地化），对应发射台，时长 1:11，视频为 `after-class-ep04-rename/after-class-ep04-rename.zh.mp4`
