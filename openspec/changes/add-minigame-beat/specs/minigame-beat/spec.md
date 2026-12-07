## ADDED Requirements

### Requirement: 真实转账谱面
《链上节拍》SHALL 用 Arc 主网最近的真实 USDC 转账生成谱面：把时间跨度压缩成约 90 秒，量化到 120 BPM 的八分音符网格，按金额档位分配 4 条轨道。≥10,000 USDC 生成长按音符，≥100,000 USDC 标为鲸鱼音符。相同输入 SHALL 生成相同谱面。系统 MUST NOT 伪造转账；真实转账不足 120 笔时，用现有的全部转账，并在结算卡上说明。结算卡 SHALL 写明谱面对应的真实时间范围和转账笔数。

#### Scenario: 鲸鱼音符
- **WHEN** 谱面输入里有一笔 250,000 USDC 的转账
- **THEN** 它生成轨 4 上的鲸鱼长按音符，按中时全屏闪光，分数加倍

#### Scenario: 确定性
- **WHEN** 用同一组转账生成两次谱面
- **THEN** 两份谱面逐个音符相同

### Requirement: 节拍判定
系统 SHALL 以音频时钟为准判定：Perfect ±45 ms、Great ±90 ms、Good ±135 ms，超出为 Miss。连击提高倍数，Miss 扣血，血量归零时结束（简单难度除外）。支持 D F J K 和方向键。

#### Scenario: Perfect
- **WHEN** 玩家在音符到达判定线前 30 ms 按下对应的键
- **THEN** 判定为 Perfect，连击加 1

### Requirement: 节拍的数据预算与隐私
系统 SHALL 优先使用城市总线已经收到的转账，不增加请求；不够时最多补读 2 次、≤60 KB，查询过滤条件里 MUST NOT 使用 `0xffff…fffe`。界面和结算卡 MUST NOT 显示地址和交易哈希。

#### Scenario: 总线数据足够
- **WHEN** 会话里已缓存 300 笔转账
- **THEN** 开局不发出任何 RPC 请求

### Requirement: 节拍画质与音频
游戏 SHALL 使用霓虹夜城风格的 three.js 场景（发光轨道、楼宇剪影随节拍闪烁、判定光环和粒子），音乐和音效全部用 WebAudio 程序化合成，不加载外部音频。高档 ≤160 次绘制、≤15 万三角面，1440×900 下 60 fps；提供低闪烁模式。

#### Scenario: 退出释放
- **WHEN** 玩家按 Esc 退出游戏
- **THEN** 所有音频节点 stop 并 disconnect，几何体和纹理全部释放
