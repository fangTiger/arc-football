# venue-gold Specification

## Purpose
TBD - created by archiving change add-venue-gold-apartments. Update Purpose after archive.
## Requirements
### Requirement: 金价、金条与过户
金店 SHALL 以 cirBTC/USDC 池子最近一次成交价作为金价（由 sqrtPriceX96 换算），金价牌 SHALL 用独立翻页呈现完整 USDC 金价，含千位分隔符和两位小数。开高低收和记分牌金价 SHALL 同样显示完整数值。Swap SHALL 更新行情，流水和跑马灯只显示铸造、销毁和过户。每次 cirBTC 铸造 SHALL 码一根金条，每次销毁熔掉一根。from 和 to 都不是池子、也不是零地址，且金额 ≥0.1 cirBTC 的转账，SHALL 演为柜台“过户”。reducer MUST 是纯函数，每个动作带 `ref` 和 `reason`，同一 ref 只计一次。

#### Scenario: 过户
- **WHEN** 专属查询读到一笔 0.25 cirBTC 在两个普通地址之间的转账
- **THEN** 柜台出现一次过户，详情卡显示金额（8 位小数）、双方地址与交易哈希

#### Scenario: 池内成交不算过户
- **WHEN** 读到一笔 from 为 cirBTC/USDC 池子的 0.5 cirBTC 转账
- **THEN** 不产生过户。金价只由池子的 Swap 更新

### Requirement: 交易日与金价简报
系统 SHALL 以 60 分钟为一个交易日，按整点对齐。换日时生成“金价简报”（1200×675）：开高低收、铸造与销毁、过户前 5，以及网址、网络、区块范围、非官方声明和“不构成交易建议”。生成时 MUST NOT 发出网络请求。

#### Scenario: 换日
- **WHEN** 时间走过整点
- **THEN** 记分牌清零，上一交易日的简报可以打开

### Requirement: 金店 HUD、场景与调试
系统 SHALL 显示记分牌（金价、本日涨跌、铸造数、销毁数、过户数、剩余时间）、流水与详情卡。场景是金店柜台：机械翻牌金价牌、玻璃柜里的金条、保险柜、小熔炉、店员、三至四盏黄铜吊灯、照向柜台及价牌的射灯、木格顶和护墙板；高档 ≤220 draw call、≤20 万三角面。系统 SHALL 只在金店处于前台时运行专属查询（每 12 秒 1 轮，每轮 1 个合并过滤条件），并用 WebAudio 合成翻牌与金属叮当声。系统 SHALL 提供 `window.__debug.venue('gold')`。链上文本 MUST NOT 写入 innerHTML。流水与详情卡的代币数量 SHALL 复用 `src/venue/amount.js` 的 `formatTokenAmount`，按代币小数位换算显示。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在金店默认机位
- **THEN** `__debug.place().render.calls` ≤ 220，`triangles` ≤ 200000

