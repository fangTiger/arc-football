## ADDED Requirements

### Requirement: 住户、亮灯与搬家
公寓楼 SHALL 把每个智能账户（`UserOperationEvent.sender`）映射为立面上的一扇窗，窗位由地址哈希决定（40 层 × 15 列），本页内不变；超过 600 个账户时，按最近活跃时间轮换最旧的窗。每次 `UserOperationEvent` SHALL 让对应的窗亮一下，`success=false` 时闪红；paymaster 不为零地址时，飘一条“物业代缴”。每次 `AccountDeployed` SHALL 来一辆搬家车，并点亮一扇新窗。reducer MUST 是纯函数，每个动作带 `ref` 和 `reason`。

#### Scenario: 失败操作
- **WHEN** 读到 sender 为 A、`success=false` 的 UserOperationEvent
- **THEN** A 的窗闪红，详情卡显示“执行失败”、gas 花费与 userOpHash

#### Scenario: 窗位稳定
- **WHEN** 同一账户先后执行 3 次操作
- **THEN** 3 次亮的是同一扇窗

### Requirement: 一夜与入住报告
系统 SHALL 以 60 分钟为“一夜”，按整点对齐。换夜时生成“入住报告”（1200×675）：活跃住户、新住户、代缴比例、失败率，以及网址、网络、区块范围和非官方声明。生成时 MUST NOT 发出网络请求。

#### Scenario: 换夜
- **WHEN** 时间走过整点
- **THEN** 记分牌清零，上一夜的入住报告可以打开

### Requirement: 公寓楼 HUD、场景与调试
系统 SHALL 显示记分牌（操作次数、活跃住户、新住户、代缴比例、失败率、剩余时间）、流水与详情卡（账户、userOpHash、paymaster、nonce、成功与否、gas 花费、交易哈希）。场景是对街仰视的高层公寓立面与底层大堂，高档 ≤200 draw call、≤20 万三角面。系统 SHALL 只在公寓楼处于前台时运行专属查询（EntryPoint 地址，每 12 秒 1 次），并用 WebAudio 合成远处车流与开关灯的咔哒声。系统 SHALL 提供 `window.__debug.venue('apartments')`。链上文本 MUST NOT 写入 innerHTML。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在公寓楼默认机位，600 扇窗全部占用
- **THEN** `__debug.place().render.calls` ≤ 200，`triangles` ≤ 200000
