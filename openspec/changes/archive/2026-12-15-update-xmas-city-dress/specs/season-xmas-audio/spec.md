## MODIFIED Requirements

### Requirement: 开场与账本树发声

系统 SHALL 在节日开启且浏览器首次用户手势允许后，直接按照城市音乐门控播放颂歌。系统 SHALL 为 `season:tree` 的亮灯事件限频播放轻柔、随金额变亮的钟琴音。

#### Scenario: 进城后解锁声音

- **WHEN** 用户进入节日城市并完成允许音频解锁的手势
- **THEN** 在声音和音乐开关允许时开始播放城市颂歌

#### Scenario: 密集树灯

- **WHEN** 短时间内收到多次树灯亮起
- **THEN** 树灯钟琴按限频规则播放
