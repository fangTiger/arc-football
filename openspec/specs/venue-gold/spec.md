# venue-gold Specification

## Purpose
TBD - created by archiving change add-venue-gold-apartments. Update Purpose after archive.
## Requirements
### Requirement: 金价、金条与过户
金店 SHALL 以 cirBTC/USDC 池子最近一次成交价作为金价（由 sqrtPriceX96 换算），金价牌 SHALL 用独立翻页呈现完整 USDC 金价，含千位分隔符和两位小数。开高低收和记分牌金价 SHALL 同样显示完整数值。每笔池子成交（Swap）SHALL 更新行情，并以“成交”进入流水和跑马灯：标出买入或卖出（沿用 `describeSwap` 的方向判定）、cirBTC 数量（8 位小数换算）和成交价。每次 cirBTC 铸造 SHALL 码一根金条，每次销毁熔掉一根。from 和 to 都不是池子、也不是零地址，且金额 ≥0.1 cirBTC 的转账，SHALL 演为柜台“过户”。reducer MUST 是纯函数，每个动作带 `ref` 和 `reason`，同一 ref 只计一次。

#### Scenario: 过户
- **WHEN** 专属查询读到一笔 0.25 cirBTC 在两个普通地址之间的转账
- **THEN** 柜台出现一次过户，详情卡显示金额（8 位小数）、双方地址与交易哈希

#### Scenario: 池内成交不算过户
- **WHEN** 读到一笔 from 为 cirBTC/USDC 池子的 0.5 cirBTC 转账
- **THEN** 不产生过户。金价只由池子的 Swap 更新

#### Scenario: 成交进流水
- **WHEN** 读到一笔池子 Swap，池子付出 0.01 cirBTC
- **THEN** 流水出现一行“买入 · 0.01 cirBTC”，带成交价和时间；详情卡显示方向、数量、成交价、池子地址和交易哈希；记分牌“成交”加 1

### Requirement: 交易日与金价简报
系统 SHALL 以 60 分钟为一个交易日，按整点对齐。换日时生成“金价简报”（1200×675）：开高低收、铸造与销毁、过户前 5，以及网址、网络、区块范围、非官方声明和“不构成交易建议”。生成时 MUST NOT 发出网络请求。

#### Scenario: 换日
- **WHEN** 时间走过整点
- **THEN** 记分牌清零，上一交易日的简报可以打开

### Requirement: 金店 HUD、场景与调试
系统 SHALL 显示记分牌（金价、本日涨跌、成交数、铸造数、销毁数、过户数、剩余时间）、流水与详情卡。场景是金店柜台：机械翻牌金价牌、玻璃柜里的金条、保险柜、小熔炉、店员、三至四盏黄铜吊灯、照向柜台及价牌的射灯、木格顶和护墙板；高档 ≤220 draw call、≤20 万三角面。系统 SHALL 只在金店处于前台时运行专属查询（每 12 秒 1 轮，每轮 1 个合并过滤条件），并用 WebAudio 合成翻牌与金属叮当声。系统 SHALL 提供 `window.__debug.venue('gold')`，其中包含回填状态。链上文本 MUST NOT 写入 innerHTML。流水与详情卡的代币数量 SHALL 复用 `src/venue/amount.js` 的 `formatTokenAmount`，按代币小数位换算显示。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在金店默认机位
- **THEN** `__debug.place().render.calls` ≤ 220，`triangles` ≤ 200000

### Requirement: 金店进场回填
主网上金店首次进入前台时，系统 SHALL 回填最近 10 分钟两个已核实池子的 Swap 日志（过滤条件只含池子地址和 Swap topic），上限 80 KB、最多 4 次请求、严格字节上限。回填结果 SHALL 直接计入当前交易日的行情、成交数和流水，不补播翻牌和金条动画。同一页再次进入时 SHALL 从上次游标续读，不重复回填。测试网 MUST NOT 回填。

#### Scenario: 刚进门就有成交
- **WHEN** 主网上第一次进入金店，过去 10 分钟池子有 80 笔成交
- **THEN** 回填完成后金价牌显示最近一笔成交价，记分牌成交数 >0，流水里有成交行，本次回填读取 ≤80 KB、≤4 次请求

#### Scenario: 回填失败
- **WHEN** 回填请求超时或超出字节上限
- **THEN** 已读到的部分照常呈现，实时查询照常接上，页面不报错

### Requirement: 金店成交动作与陈设
每笔实时成交 SHALL 在中央柜台演一次天平称量：店员把小金条放上黄铜天平，天平摆动后停稳，买入时金条推向顾客一侧，卖出时收回柜内，全程约 2 秒。同一时刻最多演一次，两次之间至少间隔 2.5 秒；期间到达的其他成交只让柜台的成交灯闪一下，MUST NOT 排队补演。回填或 `animate === false` 的成交 MUST NOT 演动作。场景 SHALL 包含无品牌的成色证书框、壁灯、玻璃柜内暖色灯带与丝绒托盘、柜台黄铜扶手、放大镜与账本、入口铜柱围栏、监控摄像头、绿植和深色抛光石材地面。高档 ≤220 次绘制、≤20 万三角面。`__debug.venue('gold')` SHALL 报告天平状态（idle/weighing）与本页成交动作次数。

#### Scenario: 连续成交
- **WHEN** 1 秒内读到 4 笔实时成交
- **THEN** 天平只演第 1 笔，其余 3 笔让成交灯各闪一次，2.5 秒后再来的成交才会再演

#### Scenario: 回填不补播
- **WHEN** 进场回填带来 60 笔成交
- **THEN** 天平保持静止，成交动作次数为 0

### Requirement: 金楼双层大厅
金店室内 SHALL 展示两层挑空、红毯通道、沿纵深排列的发光长展柜和吊灯。成色检验区与现有 cirBTC 金价牌在后景可辨认，天平、熔炉和成交演出保留。

#### Scenario: 查看金楼大堂
- **WHEN** 从地图进入金店
- **THEN** 默认画面可看到展柜、红毯与后景价格牌，原有称量和成交灯继续响应。

