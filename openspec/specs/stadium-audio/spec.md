# stadium-audio Specification

## Purpose
球场声音：WebAudio 现场合成的观众底噪、比赛音效、裁判哨与原创背景音乐，遵守浏览器自动播放限制。
## Requirements
### Requirement: 现场合成的声音
系统 SHALL 用 WebAudio 现场合成全部声音，不依赖任何音频文件：观众底噪（随比赛激动程度起伏）、踢球/传球/抢断/射门音效、进球欢呼与号角、扑出叹息、开球和终场裁判哨，并经过体育场混响。

#### Scenario: 进球
- **WHEN** 声音已开启且发生进球
- **THEN** 播放欢呼与号角，观众底噪音量明显上升后回落

### Requirement: 原创背景音乐
系统 SHALL 播放球场经典助威曲歌单作为背景音乐：Glory Glory（Battle Hymn of the Republic）、Triumphal March from Aida、When the Saints Go Marching In，均为公有领域的美国军乐队演奏录音；随机起播、顺序循环，底部显示当前曲名，点击切到下一首。MUST NOT 包含任何受版权保护的曲目或录音。若 `public/audio/bgm.mp3` 存在且为音频，SHALL 优先循环播放该文件；歌单文件全部无法加载时 SHALL 回退到原创合成音乐。

#### Scenario: 开声后播放歌单
- **WHEN** 声音已开启且未提供 `audio/bgm.mp3`
- **THEN** `__debug.state().audio.bgm` 为 `"file"`，`playing` 为 true，`#nowPlaying` 显示曲名

#### Scenario: 切歌
- **WHEN** 用户点击曲名
- **THEN** 切换到歌单中的下一首并继续播放

### Requirement: 声音开关与自动播放
系统 SHALL 默认开启声音：页面加载时即尝试启动音频；浏览器的自动播放限制拦截时，音频上下文保持挂起，页面显示"点击任意位置开启声音"提示，用户首次点击或按键后自动出声，提示消失。右上角提供声音按钮（开/关全部声音）和音乐按钮（只开/关背景音乐），偏好保存在本机；关闭后不再自动开声。页面隐藏时暂停音频，回到页面时恢复，不补播积压的音符。

#### Scenario: 浏览器拦截自动播放
- **WHEN** 首次打开页面且尚未交互
- **THEN** 音频上下文为 suspended，显示开声提示

#### Scenario: 首次交互
- **WHEN** 用户第一次点击页面任意位置
- **THEN** 音频上下文进入 running，输出电平大于 0，提示消失

#### Scenario: 关闭声音
- **WHEN** 声音正在播放时用户点击声音按钮
- **THEN** 声音停止，偏好记为关闭，之后的交互不会再自动开声

### Requirement: 场景切换时的声音
系统 SHALL 只在体育场播放体育场的现场声音和背景音乐。城市地图播放 WebAudio 合成的城市底噪（夜风、远处车流），节日启用时可额外播放独立的节日背景乐。地图和体育场之间的原有声音 SHALL 用 600 ms 交叉淡化。全局声音开关和音乐开关对所有场景都有效，系统 MUST NOT 新增音频文件。

#### Scenario: 进入体育场
- **WHEN** 声音开启时用户从地图进入体育场
- **THEN** 城市底噪在 600 ms 内淡出，体育场声音在同一时段淡入，节日城市音乐停止

#### Scenario: 声音关闭
- **WHEN** 声音开关为关时切换场景
- **THEN** 任何场景都不出声

