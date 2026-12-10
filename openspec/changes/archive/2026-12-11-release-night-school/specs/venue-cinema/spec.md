## MODIFIED Requirements

### Requirement: 视频清单
系统 SHALL 用一份元数据清单按“栏目 → 季 → 集”组织视频。每集 SHALL 有短名、媒体目录名（默认与短名相同）、中英标题、按成片实测的时长、对应场所 id 和状态（即将上映 / 已上映）。视频、字幕、封面地址 SHALL 由媒体根地址加 `/<目录>/<目录>` 和固定后缀（`.mp4`、`.jpg`、`.zh.vtt`、`.en.vtt`）拼接。媒体根地址 SHALL 默认为 `https://video.captain-dock.xyz/night-school`，构建环境变量 `VITE_CINEMA_MEDIA_BASE` 可覆盖；媒体文件 MUST NOT 进入代码仓库。新增栏目或集 MUST 只需改清单数据。Arc 夜校第 1–16 集 SHALL 为已上映。

#### Scenario: 默认媒体地址
- **WHEN** 构建时没有设置 `VITE_CINEMA_MEDIA_BASE`
- **THEN** 夜校第 13 集的视频地址为 `https://video.captain-dock.xyz/night-school/ep13-launch/ep13-launch.mp4`，该集按已上映展示

#### Scenario: 未配置媒体地址
- **WHEN** 构建时把 `VITE_CINEMA_MEDIA_BASE` 显式设为空字符串（不使用任何媒体地址）
- **THEN** 所有集按即将上映展示，不发出任何媒体请求
