## MODIFIED Requirements

### Requirement: 原创背景音乐
系统 SHALL 播放球场经典助威曲歌单作为背景音乐：Glory Glory（Battle Hymn of the Republic）、Triumphal March from Aida、When the Saints Go Marching In，均为公有领域的美国军乐队演奏录音；随机起播、顺序循环，底部显示当前曲名，点击切到下一首。MUST NOT 包含任何受版权保护的曲目或录音。若 `public/audio/bgm.mp3` 存在且为音频，SHALL 优先循环播放该文件；歌单文件全部无法加载时 SHALL 回退到原创合成音乐。

#### Scenario: 开声后播放歌单
- **WHEN** 声音已开启且未提供 `audio/bgm.mp3`
- **THEN** `__debug.state().audio.bgm` 为 `"file"`，`playing` 为 true，`#nowPlaying` 显示曲名

#### Scenario: 切歌
- **WHEN** 用户点击曲名
- **THEN** 切换到歌单中的下一首并继续播放
