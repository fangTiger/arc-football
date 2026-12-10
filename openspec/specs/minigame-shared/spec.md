# minigame-shared Specification

## Purpose
TBD - created by archiving change add-minigame-shared. Update Purpose after archive.

## Requirements

### Requirement: U 老师角色与小币兵

公共模块 SHALL 提供 U 老师 3D 角色、低于 200 三角面的小币兵几何及可实例化材质，以及 128×128 Canvas 头像。角色低于 3000 三角面，支持四种缓存表情、移动和射击动作、受击闪白及资源释放。

#### Scenario: 从追尾机位辨认角色

- **WHEN** 游戏使用 `facing: 'forward'` 并从角色身后上方观察
- **THEN** 镜头能看到蓝色币背、大号美元符号和青白粉霓虹弧

#### Scenario: 从俯视机位辨认角色

- **WHEN** 游戏使用 `facing: 'camera-up'` 并从正面上方约 60° 观察
- **THEN** 币身向上倾斜，镜头能看到带眼镜和表情的币面

### Requirement: 本机最高分

公共模块 SHALL 按游戏 ID 在 `arc-minigame-best:<id>` 保存有限非负数字，并报告最高分、是否破纪录和分差。存储不可用时在当前页面内保留记录。

#### Scenario: 提交分数

- **WHEN** 将有效分数与已保存记录比较
- **THEN** 超过纪录时更新并报告分差为零，追平时维持纪录，低于纪录时返回差值

### Requirement: 合成音效生命周期

公共模块 SHALL 在用户手势触发 `wake()` 后唤醒音频，提供 12 种支持音高、音量调整的音效，并按音色限频、限制同时调度的音源不超过 24，且通过压缩器输出。

#### Scenario: 静音或退出

- **WHEN** 游戏静音或生命周期信号中止
- **THEN** 停止播放，静音时挂起音频，上下文在退出时关闭
