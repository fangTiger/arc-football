# venue-vault Specification

## Purpose
TBD - created by archiving change add-venue-vault. Update Purpose after archive.
## Requirements
### Requirement: 金库事件与动作
系统 SHALL 从 GatewayWallet 与 GatewayMinter 的日志产出 `vault` 复合事件：Deposited 为存入，GatewayBurned 为转出，BatchProcessed 为批处理，AttestationUsed 为铸入。每个事件 SHALL 映射为金库里的一个动作：存入时胶囊滑进金库门，转出时胶囊进气动管、运钞车开向跨链桥，批处理时运钞车开出侧门，车身印批次哈希前 6 位，铸入时运钞车把胶囊送回。本页净流入 = 存入 − 转出。金额只计 USDC。reducer MUST 是纯函数，每个动作带 `ref` 和 `reason`。

#### Scenario: 存入
- **WHEN** 总线广播一笔 50,000 USDC 的 Deposited
- **THEN** 一枚胶囊从存款窗口滑进金库门，净流入指针增加 50,000

#### Scenario: 与跨链桥一致
- **WHEN** 同一条 GatewayBurned 日志被跨链桥和金库同时处理
- **THEN** 跨链桥出现一辆出城的运钞车，金库记一笔转出，两边的金额和目的域相同

### Requirement: 批处理字段
系统 SHALL 只在核实后给 BatchProcessed 的参数命名；详情卡 SHALL 显示“批次哈希”和两个地址，未核实的地址 SHALL 按原始主题位置显示，并标“字段含义待核实”。

#### Scenario: 未核实
- **WHEN** 用户点开一次批处理
- **THEN** 详情卡在同一行显示批次哈希的 6 位编号、缩写与复制按钮，复制写入完整哈希
- **AND** 已核实的 `topic[3]` 标为代币，`topic[2]` 保留原始字段名并标“字段含义待核实”，长地址也用缩写与复制按钮展示

### Requirement: 营业日与金库日报
系统 SHALL 以 60 分钟为一个营业日，按整点对齐。换班时生成“金库日报”（1200×675）：主视觉是流向桑基图（来源链 → 金库 → 目的链），另有最大存入、最大转出、批次统计，以及网址、网络、区块范围和非官方声明。生成时 MUST NOT 发出网络请求。

#### Scenario: 换班
- **WHEN** 时间走过整点
- **THEN** 记分牌清零，上一个营业日的日报可以打开

### Requirement: 进场数据
第一次进入金库时，系统 SHALL 先回放总线留存的 `vault` 事件，再回填留存之前、最近 30 分钟的 GatewayWallet 与 GatewayMinter 日志（只按地址过滤），总计 MUST NOT 超过 6 个请求、80 KB。

#### Scenario: 回填预算
- **WHEN** 用户打开页面后立即进入金库
- **THEN** 回填请求 ≤6 次、≤80 KB，流水显示最近 30 分钟的金库记录，零条时显示原因

### Requirement: 金库 HUD 与详情
系统 SHALL 显示记分牌（存入额、转出额、净流入、最热目的域、批次数、班次剩余时间）、流水、跑马灯，以及深挖（目的域流向图；与造币厂“金库调拨 / 金库转出”铸销的配对表，没有配对上的标“未配对”）。详情卡字段包括：类型、存款人或接收方、代币、金额、目的域或来源域（官方域表映射，不认识的显示“域 N”）、手续费、批次哈希、交易哈希与区块，以及 Gateway 统一余额的说明和官方文档链接。链上文本 MUST NOT 写入 innerHTML。

#### Scenario: 配对表
- **WHEN** 一笔 AttestationUsed 与同一交易的 USDC 铸造（`reason: gateway-in`）都已读到
- **THEN** 深挖配对表里两者并列，状态为“已配对”

### Requirement: 金库大厅场景、声音与调试
金库 SHALL 是地下金库大厅：圆形金库门带净流入指针、一面墙的气动管道、存款窗口、侧门车道。高档 ≤250 draw call、≤25 万三角面。系统 SHALL 用 WebAudio 合成气动管“嗖”、金库门齿轮声和运钞车引擎，进出时交叉淡化 600 ms。系统 SHALL 提供 `window.__debug.venue('vault')`，返回营业日、记分、配对数、回填状态和渲染统计。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在金库默认机位
- **THEN** `__debug.place().render.calls` ≤ 250，`triangles` ≤ 250000

#### Scenario: 运钞车道与地面反射
- **WHEN** 默认机位下运钞车从卷帘门进出
- **THEN** 运钞车沿地面黄色虚线经过左侧中景，与跨链桥运钞车同比例，整段行程避开金库门表盘
- **AND** 地面反射保留实物的色调

### Requirement: 金库排队客户
金库大厅 SHALL 有两名排队客户，在存款窗口一号窗前形成前后队列。客户位置 SHALL 按时间直接计算，不追赶移动目标：只在实际移动时播放走路动作，走路时朝向前进方向，排队等候和窗口办理时朝向窗口，MUST NOT 在走路与站立姿势之间逐帧切换。每名客户的循环 SHALL 为：从默认机位画外进场 → 排到队尾 → 前一位离开窗口后上前 → 在一号窗办理约 3 秒 → 沿外侧走出画外；在画外 SHALL 换一套衣服颜色，作为新客户重新进场。两名客户 MUST NOT 互相穿插或重叠。

#### Scenario: 动作稳定
- **WHEN** 1440×900 高档停在金库默认机位观察 20 秒
- **THEN** 两名客户行走时步伐连续、停下时保持站姿，不出现抽搐；同一时刻最多一人在一号窗办理

#### Scenario: 新客户
- **WHEN** 一名客户办完业务走出画外
- **THEN** 他以另一套衣服颜色从画外重新进场排队，不会从窗口直接绕回队尾

