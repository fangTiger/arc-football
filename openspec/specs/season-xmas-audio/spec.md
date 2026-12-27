# season-xmas-audio Specification

## Purpose
TBD - created by archiving change add-xmas-carol-audio. Update Purpose after archive.
## Requirements
### Requirement: 公有领域曲库与合成配器

系统 SHALL 使用公有领域旋律与原创配器，在 WebAudio 内生成合成后备颂歌、空间配乐和节日事件音效，并复用既有混音上下文和混响资源。节日合成声部含待播音符 SHALL 同时最多 24 声。

#### Scenario: 录音歌单全部失败

- **WHEN** 当前阶段歌单中的录音均无法播放
- **THEN** 使用按小节记录的音高与时值进行现场合成，并按阶段轮播

#### Scenario: 节日事件触发

- **WHEN** 录音播放时树灯亮起、雪橇起飞、进入冰场或触发十二日提示
- **THEN** 对应的合成音效以原有电平叠在录音之上

### Requirement: 用链上事件推进旋律

系统在使用合成后备颂歌时 SHALL 默认按固定速度运行伴奏，用实时 `city:events` 在可用的八分音符格点推进旋律。系统 SHALL 对溢出事件合并装饰音，并在连续两拍无事件时以极轻的幽灵音继续旋律。

#### Scenario: 多笔事件落在同一格

- **WHEN** 合成后备颂歌播放期间，八分音符格点积累多笔有效事件
- **THEN** 最多推进一个旋律音，并且最多播放一个高八度装饰音

#### Scenario: 链上安静

- **WHEN** 合成后备颂歌播放期间，连续两拍没有有效事件且已到旋律可推进格点
- **THEN** 伴奏保持节拍，旋律用更轻的幽灵音继续

### Requirement: 城市节日音乐门控

系统 SHALL 在城市鸟瞰及圣诞小屋播放节日背景乐。城市鸟瞰的电平比体育场背景乐低约 6 dB。系统 SHALL 服从节日状态、全局声音和音乐开关、页面可见性、场所及放映状态。系统 MUST 在关闭时清空待播触发。

#### Scenario: 开关或场所变化

- **WHEN** 节日背景音乐播放时关声、关音乐、前往地图及圣诞小屋以外的场所、隐藏页面或开始播片
- **THEN** 暂停当前录音并停止合成干声与混响，恢复播放资格后从录音暂停点继续
- **AND** 合成后备从新格点继续，静音期间的事件不会补播

#### Scenario: 离场期间回收城市资源

- **WHEN** 用户离场后城市控制器被回收，并在同一页面返回仍处于节日季的城市
- **THEN** 回收时释放媒体节点，回城时用新媒体元素续播原曲和位置

#### Scenario: 初始季节状态未知

- **WHEN** 模块加载且还未得到启用状态
- **THEN** 节日声音保持静音

### Requirement: 开场与账本树发声

系统 SHALL 在节日开启且浏览器首次用户手势允许后，直接按照城市音乐门控播放颂歌。系统 SHALL 为 `season:tree` 的亮灯事件限频播放轻柔、随金额变亮的钟琴音。

#### Scenario: 进城后解锁声音

- **WHEN** 用户进入节日城市并完成允许音频解锁的手势
- **THEN** 在声音和音乐开关允许时开始播放城市颂歌

#### Scenario: 密集树灯

- **WHEN** 短时间内收到多次树灯亮起
- **THEN** 树灯钟琴按限频规则播放

### Requirement: 调试快照

系统 SHALL 通过 `window.__debug.carol()` 提供当前曲目、发声数、近期触发数和静音状态，并提供 `source`（`recording` 或 `synth`）与 `playing`。

#### Scenario: 录音暂停或续播

- **WHEN** 城市录音因音乐开关暂停或恢复
- **THEN** `track` 保留曲名且 `source` 为 `recording`，`playing` 跟随暂停或播放状态

#### Scenario: 关闭节日

- **WHEN** 节日状态变为关闭
- **THEN** 节日控制器停止发声，卸载时释放媒体元素及 WebAudio 节点并移除调试入口

### Requirement: 市集与冰场空间配乐

相机靠近市集时系统 SHALL 播放《雪静静飘落》的合成铜管四重奏，靠近冰场时 SHALL 播放《糖梅仙子之舞》的合成钢片琴。近场声音 SHALL 随距离衰减，并与城市颂歌互相淡入淡出，复用现有混响、声音门控和二十四声全局上限。

#### Scenario: 听见市集或冰场

- **WHEN** 城市场景内相机从远处接近市集或冰场
- **THEN** 对应近场曲目渐强，原城市配乐让出音量
- **AND** 关闭节日、音乐、声音或离开城市场景时近场声部一并停止

### Requirement: 经典节日录音歌单

系统 SHALL 将登记来源、演奏者、许可和时长的 12 首本地经典录音用于城市背景乐。录音 SHALL 与节日合成器共享城市音乐门控和电平，通过独立干声入口混音。音频文件 SHALL 独立于 JavaScript 分块，且只预加载当前曲目。

#### Scenario: 常规节日轮播

- **WHEN** 城市在降临期、圣诞、节礼日、十二日或其他非元旦阶段开始播放节日音乐
- **THEN** 按包含 11 首的固定歌单从随机位置起播，随后顺序循环且相邻两首不同
- **AND** 歌单前部依次是《Jingle Bells》《Deck the Halls》《We Wish You a Merry Christmas》《O Christmas Tree》《Up on a Housetop》

#### Scenario: 元旦优先曲目

- **WHEN** 进入 `new-year` 或 `new-years-day` 阶段且允许播放背景乐
- **THEN** 《Auld Lang Syne》优先播放一次，随后按常规歌单继续播放

#### Scenario: 录音不可用

- **WHEN** 当前录音加载或解码失败
- **THEN** 跳到下一首可用录音，歌单全部尝试失败后才启用合成背景乐

#### Scenario: 午夜演出

- **WHEN** 午夜演出发出安静信号，随后在平安夜或跨年敲钟
- **THEN** 录音先淡出，现有合成钟声按原乐谱播放
- **AND** 跨年钟声结束后优先播放《Auld Lang Syne》，随后回到常规歌单

### Requirement: 节日录音署名

系统 SHALL 在关于页中以中英文标注军乐团录音的公有领域来源和 Kevin MacLeod 两首录音的 CC BY 3.0 许可，并在中文 README 记录节日歌单的来源。

#### Scenario: 查阅录音来源

- **WHEN** 用户打开关于页或中文 README 的节日音乐说明
- **THEN** 可找到 Wikimedia Commons 来源，以及《We Wish You a Merry Christmas》和《Up on a Housetop》的作者 Kevin MacLeod 与 CC BY 3.0 许可

### Requirement: 圣诞小屋录音混音

系统 SHALL 在节日开启时于地图和圣诞小屋之间复用同一录音播放器。小屋及其炉边模式 SHALL 比地图低约 6 dB，并使用约 120 Hz 高通及 5 kHz 低通的收音机音色，进出屋约 0.8 秒平滑过渡。系统 SHALL 沿用全局声音和音乐偏好及页面可见性门控。

#### Scenario: 正在播放时进出小屋

- **WHEN** 地图上的录音播放期间进入小屋，随后返回城市
- **THEN** 保留当前曲目、媒体元素和播放进度，进屋切入收音机音色，回城恢复地图音色
- **AND** 调试快照 `window.__debug.carol()` 在小屋中提供 `room: 'house'`，在地图上提供 `room: 'map'`

#### Scenario: 屋内有其他声音

- **WHEN** 八音盒发声、用户阅读《圣诞前夜》、午夜屋顶响铃或拉炮拉响
- **THEN** 收音机平滑压低至屋内电平的约 15%，且调试快照提供 `ducked: true`
- **AND** 最后一个仍在进行的活动结束后，收音机渐回原电平，`ducked` 恢复为 `false`

