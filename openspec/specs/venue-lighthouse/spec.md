# venue-lighthouse Specification

## Purpose
TBD - created by archiving change add-venue-lighthouse. Update Purpose after archive.
## Requirements
### Requirement: 光束与落点
每一次 `whale` 事件 SHALL 让灯塔光束定格并扫向落点，颜色按档位：蓝（≥10 万）、白（≥100 万）、金（≥1,000 万）。落点规则：收款方（其次付款方）是已知跨链合约时落在跨链桥，是 FxEscrow 时落在汇兑所，是 GatewayWallet 时落在金库；付款方为零地址时落在造币厂；都不是时扫向海面，海面落点由交易哈希决定。每个动作 MUST 带 `ref` 和 `reason`（档位与落点的判定依据），reducer MUST 是纯函数。

#### Scenario: 落到跨链桥
- **WHEN** 一笔 1,500,000 USDC 转给 TokenMessengerV2
- **THEN** 白色光束落在跨链桥，`reason` 写明“收款方为跨链合约 TokenMessengerV2”

#### Scenario: 扫向海面
- **WHEN** 一笔 200,000 USDC 在两个普通地址之间转账
- **THEN** 蓝色光束扫向海面，同一交易哈希两次回放的落点相同

### Requirement: 鲸鱼图鉴与鲸群
系统 SHALL 按地址统计巨鲸转账（付款方和收款方都算）：同一地址第 2 次出现时编为“鲸鱼 #n”，并获得由地址哈希决定的固定花纹，记录出现次数、累计金额和去向分布；本页上限 500 头。同一付款方到同一收款方在 120 秒内连续 3 笔时，SHALL 合并为一个“鲸群”动作，详情卡可逐笔查看。

#### Scenario: 获得编号
- **WHEN** 地址 A 第二次出现在巨鲸转账中
- **THEN** 图鉴新增“鲸鱼 #n”，之后 A 的每次出现都显示同一编号和花纹

#### Scenario: 鲸群
- **WHEN** A→B 在 90 秒内连续 3 笔 20 万
- **THEN** 产生 1 个鲸群动作，光束只打一次，详情卡列出 3 笔

### Requirement: 守夜班与守夜日志
系统 SHALL 以 60 分钟为一个守夜班，按整点对齐。换班时生成“守夜日志”报告卡（1200×675）：本班巨鲸时间线、最大三笔、鲸鱼图鉴新增、落点分布，以及网址、网络、区块范围和非官方声明。报告卡生成时 MUST NOT 发出网络请求。

#### Scenario: 换班
- **WHEN** 时间走过整点
- **THEN** 记分牌清零进入新的一班，上一班的守夜日志可以打开

### Requirement: 灯塔 HUD 与详情
系统 SHALL 显示记分牌（本班蓝、白、金次数，累计金额，最大一笔，最常见落点，班次剩余时间）、航海日志（时间、档位、金额、付款方 → 收款方、落点）和深挖（鲸鱼图鉴页、落点流向图）。详情卡字段包括：档位、金额（EURC 显示折算与是否估算）、付款方与收款方（已知合约显示角色）、落点及依据、鲸鱼编号、交易哈希与区块，地址可跳转到查地址。界面只说“大额转账”，MUST NOT 推断交易所或机构身份。链上文本 MUST NOT 写入 innerHTML。

#### Scenario: 详情卡
- **WHEN** 用户点击航海日志中的一行
- **THEN** 详情卡显示上述字段，没有“交易所”“机构”等推断字样

### Requirement: 灯室场景
灯塔场所 SHALL 是灯室：菲涅尔透镜、旋转机构、守夜人与写字桌，窗外是已加载的真实 3D 城市，光束真实扫过城市。灯室借用城市场景期间，地图的 HUD、标签和拾取 SHALL 关闭；离开灯塔后，城市的相机和控件状态 SHALL 恢复到进入前。高档时总计 ≤300 draw call、≤35 万三角面。稀疏时光束慢速巡航，日志显示“距上一头鲸鱼 x 分钟”。

#### Scenario: 往返不串
- **WHEN** 用户依次地图 → 灯塔 → 地图 → 体育场 → 地图
- **THEN** 每一步画面和 HUD 正确，WebGL2 上下文只有 1 个，回到地图时相机位置与进入灯塔前一致

### Requirement: 灯塔声音与调试
系统 SHALL 用 WebAudio 合成雾笛（档位越高越低沉）与透镜转动声，进出时交叉淡化 600 ms，全局声音开关有效。系统 SHALL 提供 `window.__debug.venue('lighthouse')`，返回班次、记分、图鉴数、留存回放数、渲染统计。

#### Scenario: 调试接口
- **WHEN** 测试脚本在灯塔内调用 `window.__debug.venue('lighthouse')`
- **THEN** 返回包含 `watch`、`totals`、`whales`、`replayed`、`render` 字段的对象

