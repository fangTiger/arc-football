# venue-apartments Specification

## Purpose
TBD - created by archiving change add-venue-gold-apartments. Update Purpose after archive.
## Requirements
### Requirement: 住户、亮灯与搬家
公寓楼 SHALL 把每个智能账户（`UserOperationEvent.sender`）映射为立面上的一扇窗，窗位由地址哈希决定（40 层 × 15 列），本页内不变；超过 600 个账户时，按最近活跃时间轮换最旧的窗。每次成功的 `UserOperationEvent` SHALL 让对应窗户亮起约三秒，再逐渐熄灭，暖色光晕宽度约为窗户的 1.5 倍。`success=false` 时 SHALL 闪红三次。paymaster 不为零地址时，约三扇窗宽或更大的“物业代缴”纸条 SHALL 从窗口飘出，约四秒内淡出，在 1440×900 下文字可读。每次 `AccountDeployed` SHALL 来一辆搬家车，并点亮一扇新窗。reducer MUST 是纯函数，每个动作带 `ref` 和 `reason`。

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
系统 SHALL 显示记分牌（操作次数、活跃住户、新住户、代缴比例、失败率、剩余时间）、流水与详情卡（账户、userOpHash、paymaster、nonce、成功与否、gas 花费、交易哈希）。场景是对街仰视的高层公寓立面与底层大堂，默认楼体约占画面高度的 90%。窗户 SHALL 以实例属性选择窗帘或室内剪影。本页出现过的住户，其窗口 SHALL 在最后一次活动后的十分钟内保持逐渐变暗的微弱暖光，其他窗户保持暗色。开启“跟随亮窗”时，镜头 SHALL 推近最近亮起的窗，呈现窗内剪影。高档 ≤200 draw call、≤20 万三角面。系统 SHALL 只在公寓楼处于前台时运行专属查询（EntryPoint 地址，每 12 秒 1 次），并用 WebAudio 合成远处车流与开关灯的咔哒声。系统 SHALL 提供 `window.__debug.venue('apartments')`。链上文本 MUST NOT 写入 innerHTML。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在公寓楼默认机位，600 扇窗全部占用
- **THEN** `__debug.place().render.calls` ≤ 200，`triangles` ≤ 200000

### Requirement: 公寓楼进场回填
主网上公寓楼首次进入前台时，系统 SHALL 回填最近 10 分钟 EntryPoint 的日志，上限 60 KB、最多 4 次请求、严格字节上限，并按现有规则分配窗位、计入当夜记分牌和流水。回填出的操作 SHALL 直接以“十分钟内微弱暖光”状态呈现，不补播亮窗、闪红、纸条和搬家车动画。同一页再次进入时 SHALL 从上次游标续读，不重复回填。测试网 MUST NOT 回填。

#### Scenario: 刚进门就有住户
- **WHEN** 主网上第一次进入公寓楼，过去 10 分钟有 25 次 UserOperation
- **THEN** 回填完成后记分牌操作次数 >0，相应窗户保持微弱暖光，流水有记录，本次回填读取 ≤60 KB、≤4 次请求

#### Scenario: 回填失败
- **WHEN** 回填请求超时或超出字节上限
- **THEN** 已读到的部分照常呈现，实时查询照常接上，页面不报错

