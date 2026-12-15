# season-xmas-audio Specification

## Purpose
TBD - created by archiving change add-xmas-carol-audio. Update Purpose after archive.
## Requirements
### Requirement: 公有领域曲库与合成配器
系统 SHALL 使用公有领域旋律与原创配器，在 WebAudio 内生成节日声音，并与既有混音上下文和混响资源共用。节日声部含待播音符 SHALL 同时最多 24 声。

#### Scenario: 节日曲目播放
- **WHEN** 打开城市节日音乐
- **THEN** 使用按小节记录的音高与时值进行现场合成，并按阶段轮播

### Requirement: 用链上事件推进旋律
系统 SHALL 默认按固定速度运行伴奏，用实时 `city:events` 在可用的八分音符格点推进旋律。系统 SHALL 对溢出事件合并装饰音，并在连续两拍无事件时以极轻的幽灵音继续旋律。

#### Scenario: 多笔事件落在同一格
- **WHEN** 八分音符格点积累多笔有效事件
- **THEN** 最多推进一个旋律音，并且最多播放一个高八度装饰音

#### Scenario: 链上安静
- **WHEN** 连续两拍没有有效事件且已到旋律可推进格点
- **THEN** 伴奏保持节拍，旋律用更轻的幽灵音继续

### Requirement: 城市节日音乐门控
系统 SHALL 在城市鸟瞰播放节日背景乐，电平比体育场背景乐低约 6 dB。系统 SHALL 服从节日状态、全局声音和音乐开关、页面可见性、场所及放映状态。系统 MUST 在关闭时清空待播触发。

#### Scenario: 开关或场所变化
- **WHEN** 节日开启且可在鸟瞰播放音乐，随后关节日、关声、关音乐、进入场所、隐藏页面或开始播片
- **THEN** 节日干声和湿声停止，恢复后从新格点继续且不补播静音期间的事件

#### Scenario: 初始季节状态未知
- **WHEN** 模块加载且还未得到启用状态
- **THEN** 节日声音保持静音

### Requirement: 开场与账本树发声
系统 SHALL 根据 `season:ceremony` 播放八音盒前奏、随倒数上行的手铃与点亮时的铜管主句，并在结束或跳过时切入颂歌。系统 SHALL 为 `season:tree` 的亮灯事件限频播放轻柔、随金额变亮的钟琴音。

#### Scenario: 完成点灯开场
- **WHEN** 依次收到 `armed`、`tick`、`lit` 和 `done`
- **THEN** 八音盒开头响一次，10 到 1 的手铃逐级上行，点亮后响铜管，结束后播放背景乐

#### Scenario: 跳过与密集树灯
- **WHEN** 收到 `skip`，随后短时间内收到多次树灯亮起
- **THEN** 直接回到背景乐，树灯钟琴按限频规则播放

### Requirement: 调试快照
系统 SHALL 通过 `window.__debug.carol()` 提供当前曲目、发声数、近期触发数和静音状态。

#### Scenario: 关闭节日
- **WHEN** 节日状态变为关闭
- **THEN** 快照显示静音及零发声，音频资源停止

### Requirement: 市集与冰场空间配乐

相机靠近市集时系统 SHALL 播放《雪静静飘落》的合成铜管四重奏，靠近冰场时 SHALL 播放《糖梅仙子之舞》的合成钢片琴。近场声音 SHALL 随距离衰减，并与城市颂歌互相淡入淡出，复用现有混响、声音门控和二十四声全局上限。

#### Scenario: 听见市集或冰场

- **WHEN** 城市场景内相机从远处接近市集或冰场
- **THEN** 对应近场曲目渐强，原城市配乐让出音量
- **AND** 关闭节日、音乐、声音或离开城市场景时近场声部一并停止

