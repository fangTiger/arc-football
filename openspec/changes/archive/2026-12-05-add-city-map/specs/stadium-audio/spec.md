## ADDED Requirements

### Requirement: 场景切换时的声音
系统 SHALL 只在体育场播放现场声音和背景音乐。城市地图播放 WebAudio 合成的城市底噪（夜风、远处车流）。地图和体育场之间切换时，两者 SHALL 用 600 ms 交叉淡化。全局声音开关和音乐开关对所有场景都有效，系统 MUST NOT 新增音频文件。

#### Scenario: 进入体育场
- **WHEN** 声音开启时用户从地图进入体育场
- **THEN** 城市底噪在 600 ms 内淡出，体育场声音在同一时段淡入

#### Scenario: 声音关闭
- **WHEN** 声音开关为关时切换场景
- **THEN** 任何场景都不出声
