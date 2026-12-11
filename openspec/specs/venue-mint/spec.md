# venue-mint Specification

## Purpose
TBD - created by archiving change add-venue-mint. Update Purpose after archive.
## Requirements
### Requirement: 铸造与销毁的动作映射
系统 SHALL 把每一次 USDC 或 EURC 的铸造映射为一次冲压动作，每一次销毁映射为一次熔炉动作；同一条日志（交易哈希 + 日志序号）只映射一次。冲压飞出的硬币数 = min(20, ⌈log10(金额)⌉ × 2)；熔炉火焰高度 = 1.15 × log10(金额) 米（金额按代币单位）。EURC 的动作发生在 EURC 小炉子上。每个动作 MUST 带 `ref` 和 `reason`，reducer MUST 是纯函数。

#### Scenario: 25 万铸造
- **WHEN** 总线广播一次 250,000 USDC 的铸造
- **THEN** 产生 1 个冲压动作，硬币数为 12，`reason` 记录“⌈log10 250000⌉ × 2 = 12”

#### Scenario: 重复日志
- **WHEN** 同一条铸造日志在回填和实时轮询中各出现一次
- **THEN** 只产生 1 个冲压动作

#### Scenario: 回放确定性
- **WHEN** 用 `tests/fixtures/city/mint.json` 和 `burn.json` 回放两次
- **THEN** 两次的动作序列完全一致

### Requirement: 净发行与 minter 编号
系统 SHALL 统计本班次和本页累计的铸造额、销毁额与净发行（铸造 − 销毁），USDC 与 EURC 分开。minter 地址 SHALL 按首次出现顺序编为“未知铸造方 #n”，同一地址在本页内编号不变；已知官方角色的地址显示角色名。

#### Scenario: 净发行
- **WHEN** 本班次铸造 1,862,400 USDC、销毁 1,140,200 USDC
- **THEN** 记分牌显示净发行 +722,200 USDC

#### Scenario: minter 编号稳定
- **WHEN** 同一个 minter 地址先后铸造 3 次
- **THEN** 3 次的详情卡都显示同一个编号

### Requirement: 原因识别
系统 SHALL 用城市总线给出的原因显示铸造或销毁的来由：`cctp-in` / `cctp-out` 显示为“跨链入城 / 跨链出城”，`gateway-in` / `gateway-out` 显示为“金库调拨 / 金库转出”，`other` 显示为“其他”。总线尚未给出原因时 SHALL 显示“待识别”，收到 `supply.reason` 后就地更新流水标签，并让后续硬币改走对应的传送带。造币厂 MUST NOT 为原因识别单独读取 receipt。详情卡 SHALL 列出判定所依据的日志（合约角色、日志序号）。

#### Scenario: 跨链入城
- **WHEN** 某次铸造的同一交易里有 MintAndWithdraw
- **THEN** 原因为“跨链入城”，硬币沿“跨链桥”传送带流出，详情卡列出该日志的合约角色和日志序号

#### Scenario: 不读 receipt
- **WHEN** 用户在造币厂打开 10 张详情卡
- **THEN** 没有发出任何 `eth_getTransactionReceipt` 请求

### Requirement: 班次与班次报表
系统 SHALL 以 10 分钟为一个班次，按真实时钟整 10 分钟对齐。班次结束时，场景 SHALL 播放换班（汽笛、警示灯、黑板擦写），并生成班次报表报告卡（1200×675）：铸造和销毁的笔数与金额、净发行、最大一炉、原因构成、minter 前 5、EURC 小计，以及网址和非官方声明。报告卡 SHALL 可下载和分享，生成时 MUST NOT 发出网络请求。

#### Scenario: 换班
- **WHEN** 时间从 21:49:59 走到 21:50:00
- **THEN** 场景播放换班，记分牌清零进入第 N+1 班，第 N 班的报表可以打开

### Requirement: 进场回填
用户第一次进入造币厂时，系统 SHALL 回填最近 10 分钟 USDC 和 EURC 的 Mint、Burn 日志，最多 60 KB，每页只回填一次。回填的事件 SHALL 计入记分、流水和净发行曲线，但不播放冲压和熔炉动画。

#### Scenario: 一进门就有数据
- **WHEN** 用户打开页面后第一次进入造币厂
- **THEN** 回填完成后流水列表里有最近 10 分钟的铸造和销毁记录，记分牌不为空

### Requirement: 造币厂 HUD 与详情
系统 SHALL 显示：班次记分牌（铸造额、销毁额、净发行、本页累计净发行、班次剩余时间）、流水列表（时间、类型、金额、原因标签）、LED 跑马灯、净发行曲线。点击流水或场景里的动作 SHALL 打开详情卡，字段包括：类型、金额、代币、接收方或销毁方、minter、原因与证据日志、Mint/Burn 与零地址 Transfer 的交叉校验、交易哈希与区块、映射公式；地址可跳转到查地址。链上文本 MUST NOT 写入 innerHTML。

#### Scenario: 详情卡字段
- **WHEN** 用户点击一条铸造流水
- **THEN** 详情卡显示上述全部字段，交易哈希链接到区块浏览器，标题按语言显示“铸造详情”或“Mint detail”；销毁流水对应“销毁详情”或“Burn detail”

#### Scenario: 连冲合并
- **WHEN** 超过 12 个待播动作被合并，用户打开其中一笔流水
- **THEN** 详情卡可逐笔打开合并组中的原始记录并查看各自的映射公式

### Requirement: 造币车间场景与地图外观
造币厂室内 SHALL 包括冲压机、熔炉、净发行指针表、三条传送带（跨链桥 / 金库 / 其他）、班次黑板、EURC 小炉子和工人。关键光源有实时阴影，金属件有反射。高档 ≤280 draw call、≤30 万三角面。地图上的造币厂外观 SHALL 有近景可读的中英招牌和发光烟囱，烟囱亮度随铸造热度分 5 档变化。硬币和招牌 MUST NOT 使用任何真实品牌 logo。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在造币厂默认机位
- **THEN** `__debug.place().render.calls` ≤ 280，`triangles` ≤ 300000

#### Scenario: 夜间地图辨识
- **WHEN** 在桌面地图查看造币厂近景或总览
- **THEN** 厂房可见暖色立面、高窗、招牌下灯带和烟囱检修灯，厂房外观照明不新增实时光源，高档总览仍 ≤ 280 draw call

### Requirement: 造币厂声音与调试
系统 SHALL 用 WebAudio 合成造币厂的底噪和事件音（冲压、熔炉、换班汽笛），进出时交叉淡化 600 ms，全局声音开关有效。系统 SHALL 提供 `window.__debug.venue('mint')`，返回班次、记分、动作数、原因缓存数、回填状态。

#### Scenario: 调试接口
- **WHEN** 测试脚本在造币厂内调用 `window.__debug.venue('mint')`
- **THEN** 返回包含 `shift`、`totals`、`actions`、`reasons`、`backfill` 字段的对象

### Requirement: 场所金额显示
系统 SHALL 与跨链桥共用金额格式。记分牌、流水和跑马灯固定两位小数，绝对值达到一万时使用中文“万”或英文 K/M 缩写。详情卡金额 SHALL 保留完整六位小数。

#### Scenario: 中文金额显示
- **WHEN** 一笔铸造金额为 250,000 USDC
- **THEN** 流水显示“+25.00万 USDC”，详情卡显示“250,000.000000”

### Requirement: 造币厂陈设与灯光
造币厂 SHALL 包含左侧仓储区的托盘硬币袋、捆扎木箱、油桶和叉车，前景的防撞桩和工具推车，沿墙的管道、阀门、配电柜和无文字的安全图示牌，屋架下的通风管，以及高窗冷色天光。冲压机和熔炉周围保留暖色重点光。新布景 MUST NOT 遮挡总览、冲压、熔炉和 EURC 四个机位的主体，也不阻挡工人路线。高档 ≤220 次绘制、≤20 万三角面。

#### Scenario: 机位不被遮挡
- **WHEN** 跟随镜头切到冲压、熔炉或 EURC 机位
- **THEN** 对应设备的中心点从镜头看过去，第一个命中的是设备本身而不是新布景

#### Scenario: 画面不再一片橙色
- **WHEN** 打开造币厂总览
- **THEN** 高窗区域能看到冷色天光，整体曝光高于升级前

### Requirement: 造币厂固定设施交互
冲压机、净发行表盘、三条原因传送带、本期黑板和熔炉 SHALL 常驻可拾取且悬停高亮。点击 SHALL 打开本期铸销、净发行曲线、分类明细及最近一笔、本期报告或销毁明细。空数据 SHALL 显示说明，固定设施不得夺取临时动作的点击。

#### Scenario: 造币厂固定设施交互
- **WHEN** 用户点击有记录的原因传送带
- **THEN** 能查看汇总并从最新一笔打开已有交易详情

