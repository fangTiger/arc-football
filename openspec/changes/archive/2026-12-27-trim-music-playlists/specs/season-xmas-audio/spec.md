## MODIFIED Requirements
### Requirement: 经典节日录音歌单

系统 SHALL 将登记来源、演奏者、许可和时长的 4 首本地经典录音用于城市背景乐。录音 SHALL 与节日合成器共享城市音乐门控和电平，通过独立干声入口混音。音频文件 SHALL 独立于 JavaScript 分块，且只预加载当前曲目。

#### Scenario: 常规节日轮播

- **WHEN** 城市在降临期、圣诞、节礼日、十二日或其他非元旦阶段开始播放节日音乐
- **THEN** 按包含 3 首的固定歌单从随机位置起播，随后顺序循环且相邻两首不同
- **AND** 歌单依次是《Jingle Bells》《Deck the Halls》《Carol of the Bells》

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

系统 SHALL 在关于页中以中英文标注军乐团录音的公有领域来源，并在中文 README 记录节日歌单的来源。

#### Scenario: 查阅录音来源

- **WHEN** 用户打开关于页或中文 README 的节日音乐说明
- **THEN** 可找到 Wikimedia Commons 来源和公有领域说明
