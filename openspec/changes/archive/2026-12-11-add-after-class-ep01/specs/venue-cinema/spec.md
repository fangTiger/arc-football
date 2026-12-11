## MODIFIED Requirements
### Requirement: 视频清单
系统 SHALL 用一份元数据清单按“栏目 → 季 → 集”组织视频。每集 SHALL 有短名、媒体目录名（默认与短名相同）、中英标题、按成片实测的时长、对应场所 id 和状态（即将上映 / 已上映）。视频、字幕、封面地址 SHALL 由媒体根地址加 `/<目录>/<目录>` 和固定后缀（`.mp4`、`.jpg`、`.zh.vtt`、`.en.vtt`）拼接。集 MAY 标记为分语言配音：这样的集按当前界面语言取 `<目录>.<语言>.mp4`、`<目录>.<语言>.jpg` 和唯一一条同语言字幕 `<目录>.<语言>.vtt`，时长 MAY 按语言分别记录。媒体根地址 SHALL 默认为 `https://video.captain-dock.xyz/night-school`，构建环境变量 `VITE_CINEMA_MEDIA_BASE` 可覆盖；媒体文件 MUST NOT 进入代码仓库。新增栏目或集 MUST 只需改清单数据。Arc 夜校第 1–16 集与《下课以后》第 1 集 SHALL 为已上映。

#### Scenario: 默认媒体地址
- **WHEN** 构建时没有设置 `VITE_CINEMA_MEDIA_BASE`
- **THEN** 夜校第 13 集的视频地址为 `https://video.captain-dock.xyz/night-school/ep13-launch/ep13-launch.mp4`，该集按已上映展示

#### Scenario: 分语言配音
- **WHEN** 英文界面下取《下课以后》第 1 集的媒体地址
- **THEN** 视频为 `https://video.captain-dock.xyz/night-school/after-class-ep01-here/after-class-ep01-here.en.mp4`，封面为同目录 `.en.jpg`，只有英文字幕 `.en.vtt`，时长显示 1:23

#### Scenario: 未配置媒体地址
- **WHEN** 构建时把 `VITE_CINEMA_MEDIA_BASE` 显式设为空字符串（不使用任何媒体地址）
- **THEN** 所有集按即将上映展示，不发出任何媒体请求

### Requirement: 播放层
点击已上映的集 SHALL 在放映厅场景的巨幕上直接播放该集视频（视频贴图），场景保持渲染，镜头平滑推到巨幕占满大部分画面的观影机位，厅内灯光调暗。视频在用户点击播放前 MUST NOT 加载（巨幕只显示海报和播放按钮）。SHALL 提供底部放映控制条：播放/暂停、进度、字幕（按界面语言默认，可关闭或切换）、上一集、下一集、对应场所、全屏；鼠标静止后控制条淡出。分语言配音的集，字幕 SHALL 只提供视频语言一种（可关闭），没有地址的字幕 MUST NOT 发请求；放映中切换界面语言 SHALL 不中断当前视频。字幕 SHALL 以文字层（textContent）显示。全屏 SHALL 让同一视频元素进入浏览器全屏且进度不中断。Esc SHALL 依次退出全屏、停止放映、离场。放映期间 SHALL 暂停城市氛围音乐，停止后恢复。`?place=cinema&ep=<短名>` SHALL 选中该集并在巨幕上显示海报与播放按钮，不自动加载视频。无 WebGL 时 MAY 退回弹出播放层。

#### Scenario: 点击才加载
- **WHEN** 选中已上映的集但用户尚未点击播放
- **THEN** 没有对视频文件的网络请求，巨幕显示海报与播放按钮

#### Scenario: 巨幕放映
- **WHEN** 用户点击播放
- **THEN** 视频在场景巨幕上播放，场景持续渲染，节目单自动收起，镜头推近

#### Scenario: 分语言配音的字幕
- **WHEN** 中文界面播放《下课以后》第 1 集
- **THEN** 播放中文配音视频，字幕选项只有“字幕关闭”和“中文字幕”，不请求英文字幕

#### Scenario: 全屏
- **WHEN** 放映中用户点击全屏后再退出全屏
- **THEN** 视频进度连续，回到巨幕放映

### Requirement: 放映厅单一语言显示
放映厅的节目单、海报、幕布、播放层、立牌和地图介绍卡放映行 SHALL 只显示当前界面语言的文字，MUST NOT 中英并列。切换界面语言时 SHALL 重绘生成海报与幕布。发布到现有单一封面地址的成片封面 SHALL 使用无文字画面，以便在两种界面语言中复用；分语言配音的集按语言各有一张封面，MAY 带该语言文字。集号文案 SHALL 按栏目区分：夜校为“第 N 课 / LESSON NN”，《下课以后》为“第 N 集 / EP. NN”。

#### Scenario: 中文界面
- **WHEN** 界面为中文
- **THEN** 卡片与生成海报只显示中文标题与中文标识（如“第 1 课”“非官方科普”），不出现英文副标题

#### Scenario: 英文界面
- **WHEN** 界面为英文
- **THEN** 卡片与生成海报只显示英文标题与英文标识

#### Scenario: 《下课以后》集号
- **WHEN** 中文界面打开《下课以后》栏目
- **THEN** 第 1 集卡片显示“第 1 集 · 1:27”和标题“到！”
