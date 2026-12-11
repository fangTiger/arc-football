# venue-keys Specification

## Purpose
TBD - created by archiving change add-venue-bazaar-keys. Update Purpose after archive.
## Requirements
### Requirement: 磨钥匙
钥匙铺 SHALL 把每次 USDC 或 EURC 的 ERC-20 Approval，以及每次 Permit2 Approval，映射为磨一把钥匙挂上墙。钥匙铺 SHALL 每 12 秒用 1 个合并过滤条件查询 USDC、EURC、Permit2 地址与两种 Approval 签名，降级时间隔为 24 秒，地图抽样复用该过滤条件。解析时只接受 USDC 或 EURC 发出的 ERC-20 Approval，以及 Permit2 发出的 Permit2 Approval。钥匙属性为：齿数 = clamp(⌈log10 额度⌉, 1, 12)，钥匙环颜色 = 代币；额度为无限（ERC-20 为 2^256−1，Permit2 为 2^160−1）时磨出发红光的“万能钥匙”，并亮起通用安全提示；额度为 0 时为“钥匙回收”，钥匙投进回收桶。Permit2 的到期时间显示为钥匙上的沙漏。墙上最多 300 把钥匙，超出时覆盖最旧的。reducer MUST 是纯函数，每个动作带 `ref` 和 `reason`。

#### Scenario: 无限授权
- **WHEN** 读到一笔额度为 2^256−1 的 USDC Approval
- **THEN** 磨出一把万能钥匙，墙上亮起通用安全提示，提示内容不点名任何地址

#### Scenario: 回收
- **WHEN** 读到一笔额度为 0 的 Approval
- **THEN** 一把钥匙投进回收桶，回收数加 1

### Requirement: 被授权方墙与联动
系统 SHALL 把本时段被授权次数前 8 名的合约挂成门牌，已知合约显示角色。被授权方是 FxEscrow 时，系统 SHALL 广播 `keys.hint { place: 'fx' }`，地图与汇兑所门口亮起“有人准备换汇”；是 DEX 池管理器或池子时，广播 `{ place: 'bazaar', pool }`，夜市对应摊位亮一下。提示每 10 秒最多 1 次。

#### Scenario: 换汇前兆
- **WHEN** 一笔 Permit2 Approval 的 spender 为 FxEscrow
- **THEN** 10 秒内地图上汇兑所门口亮起“有人准备换汇”

### Requirement: 营业时段与安全小报
系统 SHALL 以 30 分钟为一个营业时段，按整半点对齐。换时段时生成“安全小报”（1200×675）：无限授权比例、被授权最多的合约、回收比例、本时段磨钥匙数，以及网址、网络、区块范围和非官方声明。生成时 MUST NOT 发出网络请求。

#### Scenario: 换时段
- **WHEN** 时间走过整点或半点
- **THEN** 记分牌清零，上一时段的小报可以打开

### Requirement: 钥匙铺 HUD、场景与调试
系统 SHALL 显示记分牌（本时段磨钥匙数、无限授权占比、回收数、剩余时间）、流水、被授权方排行与明细。详情卡字段包括：授权人、代币、被授权方（角色）、额度或“无限”、到期时间、交易哈希，并附“如何查看和撤销授权”的通用说明（只链接区块浏览器，本站不连钱包）。场景是老式钥匙铺：柜台、磨钥机、挂满钥匙的墙、回收桶、店主；高档 ≤220 draw call、≤20 万三角面。系统 SHALL 用 WebAudio 合成磨钥机和钥匙叮当声。系统 SHALL 提供 `window.__debug.venue('keys')`。安全提示 MUST NOT 把任何具体地址标为危险。链上文本 MUST NOT 写入 innerHTML。

#### Scenario: 默认机位与授权流水
- **WHEN** 1440×900 视口打开钥匙铺
- **THEN** 左侧完整显示被授权方门牌标题和最多 8 张门牌，正面钥匙可辨别齿形，万能钥匙发红光
- **AND** 流水每行有时间、代币、额度和被授权方，零额度显示“回收”，无限额度显示“无限”

#### Scenario: 详情卡
- **WHEN** 用户点击一把 Permit2 钥匙
- **THEN** 详情卡显示到期时间和上述字段，以及撤销授权的通用说明，没有“连接钱包”按钮

### Requirement: 钥匙铺挂墙动作与陈设
非回收的实时授权 SHALL 在磨钥匙机磨完后飞到钥匙墙上自己的挂钩，然后才在墙上显示。正在演和排队中的授权 MUST NOT 提前出现在墙上；页面离开（suspend）时 MUST 立即把它们补挂到墙上。回收动画保持丢进回收桶。场景 SHALL 采用深墨绿护墙板、暗色墙纸和深色人字纹地板，并包含台钳、锉刀、钥匙坯托盘、挂锁陈列板、收银铃、钥匙圈转架、工具柜和钥匙形招牌剪影，不出现真实品牌。高档 ≤220 次绘制、≤20 万三角面。`__debug.venue('keys')` SHALL 报告当前动画阶段（grind/fly/recycle/idle）和墙上暂缓显示的授权数。

#### Scenario: 授权挂墙
- **WHEN** 读到一笔新授权
- **THEN** 钥匙先在磨钥匙机上磨，再飞到第 0 格挂钩，飞到之前墙上暂缓显示数为 1，飞到后为 0

#### Scenario: 离开页面
- **WHEN** 队列里还有 3 笔授权时返回城市
- **THEN** 暂缓显示数归零，三把钥匙都挂在墙上

### Requirement: 锁匠工坊地图地标

地图中的钥匙铺 SHALL 在原址呈现约为原高 2 至 2.5 倍的锁匠工坊，以黄铜、暗木、双层拱窗锁具陈列、铜色雨棚、灯笼、台阶和光池形成暖金门面，并保留可从远景识别的巨型发光屋顶钥匙。

#### Scenario: 总览与聚焦钥匙铺

- **WHEN** 访客从城市总览点击钥匙铺
- **THEN** 远景可读出钥匙剪影，聚焦画面容纳整栋建筑、台阶和介绍卡
- **AND** 钥匙流光在近景缓慢播放，减少动态效果时定格
- **AND** 车道及相邻标注可正常通行和点击，原有进场方式继续可用

### Requirement: 扩大锁匠店堂
店堂 SHALL 扩至原面积约两倍以上，以完整取景展示柜台、数据钥匙墙、锁具陈列、工坊、等候区、临街橱窗及暖金灯光。既有榜单、回收桶语义与规则 SHALL 保持。

#### Scenario: 扩大锁匠店堂
- **WHEN** 用户进入钥匙铺
- **THEN** 能看到完整店堂并继续查看原有可点击物

