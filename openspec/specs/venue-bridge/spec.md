# venue-bridge Specification

## Purpose
TBD - created by archiving change add-venue-bridge. Update Purpose after archive.
## Requirements
### Requirement: 跨链事件解析
系统 SHALL 解析 TokenMessengerV2 的 DepositForBurn（`0x0c8c1cbd…`）与 MintAndWithdraw（`0x50c55e91…`），MessageTransmitterV2 的 MessageReceived（`0xff48c13e…`），GatewayWallet 的 GatewayBurned（`0x12ee2719…`），以及 GatewayMinter 的 AttestationUsed（`0xbb312ce0…`）。GatewayWallet 的 Deposited 与 BatchProcessed SHALL 只分类计数；MessageSent SHALL 只计数。bytes32 地址的前 12 字节全为 0 时，系统 SHALL 解码为 EVM 地址；否则显示 32 字节缩写，并且不提供查地址跳转。代币不是 USDC 的跨链记录 SHALL 只计数（`nonUsdc`），不生成车辆。

#### Scenario: 解析真实日志
- **WHEN** 用 `tests/fixtures/city/bridge.json`（12-06 主网摸底日志）回放
- **THEN** 每条 DepositForBurn、MintAndWithdraw、GatewayBurned、AttestationUsed 都解析出方向、金额、对端域，且没有 `dropped.invalid`

#### Scenario: 非 EVM 接收方
- **WHEN** DepositForBurn 的 `destinationDomain` 为 5（Solana），`mintRecipient` 的前 12 字节不全为 0
- **THEN** 详情卡把接收方显示为 32 字节缩写，并且没有“查地址”链接

### Requirement: 车型、链名与车道
系统 SHALL 按协议和快慢档决定车型：CCTP 中 `minFinalityThreshold`（转出）或 `finalityThresholdExecuted`（转入）≤1000 的为跑车，≥2000 的为货车，1001–1999 按货车处理并标“未定义档位”；Gateway 一律为运钞车。对端域 SHALL 按官方 CCTP 域表映射为链名，不认识的显示“域 N”，MUST NOT 使用任何链或机构的 logo。车厢箱子数 = min(8, ⌈log10 金额⌉)，至少 1 个。车道 SHALL 按最近 1 小时各对端链的车次排名：前 5 条链各占一条车道，其余并入“其他链”；每 10 分钟按真实时钟重排一次，灯牌翻面换字。域 26 为独立的“Arc 本链 / Arc (same chain)”车道和航线节点，不计入外链排名。

#### Scenario: 快速转出到 Base
- **WHEN** 一笔 DepositForBurn 的 `minFinalityThreshold` 为 1000、`destinationDomain` 为 6、金额为 5,000 USDC
- **THEN** 生成一辆开往对岸的跑车，链名为 Base，车厢有 4 个箱子

#### Scenario: 未知域
- **WHEN** 对端域为 99
- **THEN** 链名显示“域 99”，车辆停在“其他链”车道

#### Scenario: 车道稳定
- **WHEN** 两次重排之间某条链的车次超过了第 5 名
- **THEN** 车道不变，到下一个整 10 分钟才重排

#### Scenario: 独立本链通道
- **WHEN** Gateway 对端域为 26
- **THEN** 运钞车走本链通道，航线图可单独筛出本链，外链排名不受该车次影响

### Requirement: 通行时段与报表
系统 SHALL 以 60 分钟为一个通行时段，按整点对齐。时段结束时收费站亮灯换岗，并生成“通行时段报表”报告卡（1200×675）：航线图（各链进出金额）、进城和出城前 5 名、净流入、三种车型占比、最忙的一分钟，以及网址、网络、区块范围和非官方声明。报告卡 SHALL 可下载和分享，生成时 MUST NOT 发出网络请求。

#### Scenario: 整点换班
- **WHEN** 时间从 21:59:59 走到 22:00:00
- **THEN** 记分牌清零进入新时段，上一时段的报表可以打开

### Requirement: 跨链桥 HUD 与详情
系统 SHALL 显示记分牌（进城额、出城额、净流入、车次、快速占比、最忙车道、时段剩余时间）、流水列表、LED 跑马灯（单笔 ≥100 万的大车）和航线图深挖（点一条链，筛出该链本页的车次）。点击车辆或流水 SHALL 打开详情卡，字段包括：方向、协议与车型、来源或去向链、金额与手续费、发送方和接收方、配对的铸造或销毁、交易哈希与区块，以及说明“另一条链上的对应交易需要到对方链的浏览器查看；本站只读取 Arc 一侧的记录”。链上文本 MUST NOT 写入 innerHTML。记分牌、流水和跑马灯金额固定两位小数，绝对值达到一万时使用中文“万”或英文 K/M 缩写。详情卡金额与已知手续费保留完整六位小数。选中航线节点时须高亮对应连线。

#### Scenario: 详情卡
- **WHEN** 用户点击一辆运钞车
- **THEN** 详情卡显示协议“Gateway 型”、对端链名、金额、发送方和接收方，以及上述说明

### Requirement: 进场回填
用户第一次进入跨链桥时，系统 SHALL 回填最近 30 分钟这 4 个跨链地址的日志，最多 120 KB，每页只回填一次。回填数据 SHALL 计入记分、流水、车道排名和航线图，但不播放车辆动画。

#### Scenario: 一进门就有数据
- **WHEN** 用户打开页面后第一次进入跨链桥
- **THEN** 回填完成后流水列表里有最近 30 分钟的车次，航线图不为空

### Requirement: 收费站场景
跨链桥场所 SHALL 是桥头收费站的夜景：收费亭和抬杆、车道上方的链名灯牌、双向车流（车灯和尾灯）、斜拉桥塔、对岸岛屿灯簇、海面反射，以及一间控制室，室内大屏实时显示航线图。转入的车从对岸开向城市，转出的车反向；车辆通过收费站时抬杆。六个主收费口共用钢结构顶棚，带双语招牌、灯带、筒灯、暖光收费亭和带防撞设施的道闸。本链通道独立。低粗糙度湿沥青呈现光斑及灯光反射，对岸楼群以窗灯和薄雾形成远景。桌面高档 SHALL 把对岸呈现为左右伸出画面的连续海岸：有堤岸、滨海路灯和行道树，桥面与入城大道对齐相接，楼群由岸边到远处逐层升高并在上方留出天空；低档 MAY 沿用小岛灯簇。车辆按约 4.5、9、6 米建模，进站减速、抬杆后加速。1440×900 高档 ≤280 draw call、≤30 万三角面，默认机位帧处理时间中位数 ≤12 ms，满载 40 车 ≤16 ms。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在跨链桥默认机位
- **THEN** `__debug.place().render.calls` ≤ 280，`triangles` ≤ 300000

#### Scenario: 望向对岸
- **WHEN** 用户在桌面高档的默认机位看向桥的尽头，或左右拖动镜头
- **THEN** 桥面接进对岸的大道，两侧是连续岸线，画面里没有孤立的小岛
- **AND** 拖动时桥头、大道和岸线保持对齐

### Requirement: 跨链桥声音与调试
系统 SHALL 用 WebAudio 合成车流底噪（随车次变化）、喇叭（音高按金额）、抬杆“嘀”声和海风，进出时交叉淡化 600 ms，全局声音开关有效。系统 SHALL 提供 `window.__debug.venue('bridge')`，返回时段、记分、车道、车辆数、回填状态和渲染统计。

#### Scenario: 调试接口
- **WHEN** 测试脚本在跨链桥内调用 `window.__debug.venue('bridge')`
- **THEN** 返回包含 `period`、`totals`、`lanes`、`vehicles`、`backfill`、`render` 字段的对象

### Requirement: 跨链桥环境与灯光
跨链桥 SHALL 包含：
- 引道车道箭头、反光道钉、带反光片的护栏、路灯与灯下光斑、无品牌限速龙门架；
- 路侧护坡、草地与隔离网；
- 桥面灯与斜拉索灯带、塔顶按节奏闪烁的红色航空警示灯；
- 江面倒影与只亮航行灯的远处小船、第二层更远的天际线；
- 每辆车车头前方路面的灯光投影。

车灯投影 MUST 跟随车辆实例，车辆隐藏时一起隐藏，且不新增实时光源。新布景 MUST NOT 遮挡收费站车道牌和车辆拾取。高档 ≤220 次绘制、≤20 万三角面。

#### Scenario: 车灯跟随
- **WHEN** 一辆车从收费站驶出
- **THEN** 它前方路面的灯光投影随车移动，车辆离场后投影消失

#### Scenario: 警示灯闪烁
- **WHEN** 场景运行
- **THEN** 两座塔顶的红色警示灯约每 1.5 秒闪一次

### Requirement: 空闲画面
跨链桥超过 5 分钟没有车次时，收费亭显示屏 SHALL 写“距上一车 X 分钟”，收费员 SHALL 做空闲动作。 空闲动作 SHALL 属于背景活动：MUST NOT 可点击，MUST NOT 进入流水或统计，MUST NOT 呈现得像一笔真实交易；出现真实事件时 SHALL 立即恢复正常画面。

#### Scenario: 进入空闲
- **WHEN** 跨链桥 6 分钟没有车次
- **THEN** 收费亭显示“距上一车 6 分钟”，收费员在做空闲动作

#### Scenario: 事件打断空闲
- **WHEN** 处于空闲画面时来了一笔真实事件
- **THEN** 立即恢复正常画面并播放该事件的动作

