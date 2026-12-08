# 借贷行设计

## 主网摸底（12-09）
- 合约：`0x34cd04070dd72b14e241112f6d83812df5af7fcd`，单例借贷合约，按 `bytes32` 市场 id 隔离；所有事件 topic1 为市场 id。
- 2 小时样本：51 条事件，约 37 KB（两页：31.8 KB + 6.0 KB）。55 分钟样本：32 条。
- 3 个市场（借出均为 USDC `0x3600…0000`，6 位小数）：

| 市场 id 前缀 | 抵押物 | 清算线 | 存款 | 借款 | 利用率 |
|---|---|---|---|---|---|
| 0xc2db905f17 | cirBTC `0x171a…baa0`（8 位） | 86% | 193,827,668.9 | 69,660,094.3 | 35.9% |
| 0x28b684e228 | syrupUSDC `0x0dc6…ee39`（6 位） | 91.5% | 2,218,246.7 | 1,996,417.9 | 90.0% |
| 0x2f192dcd77 | WETH `0x128c…edb`（18 位） | 86% | 89,316.9 | 67,455.5 | 75.5% |

## 事件（topic0 已按签名计算并与主网样本前缀核对）
| 事件 | topic0 | 字段（indexed 在 topics） |
|---|---|---|
| Supply | 0xedf8870433c83823eb071d3df1caa8d008f12f6440918c20d75a3602cda30fe0 | id, caller, onBehalf ‖ assets, shares |
| Withdraw | 0xa56fc0ad5702ec05ce63666221f796fb62437c32db1aa1aa075fc6484cf58fbf | id, onBehalf, receiver ‖ caller, assets, shares |
| Borrow | 0x570954540bed6b1304a87dfe815a5eda4a648f7097a16240dcd85c9b5fd42a43 | id, onBehalf, receiver ‖ caller, assets, shares |
| Repay | 0x52acb05cebbd3cd39715469f22afbf5a17496295ef3bc9bb5944056c63ccaa09 | id, caller, onBehalf ‖ assets, shares |
| SupplyCollateral | 0xa3b9472a1399e17e123f3c2e6586c23e504184d504de59cdaa2b375e880c6184 | id, caller, onBehalf ‖ assets |
| WithdrawCollateral | 0xe80ebd7cc9223d7382aab2e0d1d6155c65651f83d53c8b9b06901d167e321142 | id, onBehalf, receiver ‖ caller, assets |
| Liquidate | 0xa4946ede45d0c6f06a0f5ce92c9ad3b4751452d2fe0e25010783bcab57a67e41 | id, caller, borrower ‖ repaidAssets, repaidShares, seizedAssets, badDebtAssets, badDebtShares |
| AccrueInterest | 0x9d9bd501d0657d7dfe415f779a620a62b78bc508ddc0891fbbd8b7ac0f8fce87 | id ‖ prevBorrowRate, interest, feeShares |

- Supply/Withdraw/Borrow/Repay 的 assets 是借出币（loanToken）数量；SupplyCollateral/WithdrawCollateral 与 Liquidate.seizedAssets 是抵押物数量。
- 未知 topic0 忽略；字段不足或 data 长度不符的日志丢弃，不抛错。

## 只读调用
- `idToMarketParams(bytes32)` 选择器 `0x2c3c9157`，返回 loanToken、collateralToken、oracle、irm、lltv（WAD）。参数不变，进场读一次后缓存在内存。
- `market(bytes32)` 选择器 `0x5c60e39a`，返回 totalSupplyAssets、totalSupplyShares、totalBorrowAssets、totalBorrowShares、lastUpdate、fee（均为 uint128 占满 32 字节字）。进场读一次，之后每 60 秒刷新，离场停止。
- 两者都走现有批量查询（Multicall3 批次，`immutable` 路由，令牌只在落到官方节点时领取）；失败时显示“市场状态读取中”，不重试风暴。
- 利用率 = totalBorrowAssets / totalSupplyAssets；借款年化 = 最近一条 AccrueInterest 的 prevBorrowRate / 1e18 × 31,536,000。

## 回填
- 只按合约地址过滤（不带 topics），2 小时窗口，`pageBlocks: 7000, maxPageBlocks: 7000`，≤80 KB、≤4 次请求，`keepPartialOnError`。
- 实时轮询 15 秒，同一地址过滤。

## 场景
- 夜间借贷大厅：大理石地面、柜台一字排开，最多 3 个市场柜台（按存款排序），每个柜台设柜员、玻璃水箱、红色清算线刻度、利率牌和按抵押物着色的保险柜。将存款按借出币小数位换算后，与最大柜台存款每差一个数量级就扣减 25% 的可变高度，最低保留 18%。水箱借出部分换色，利率牌显示本地化的存款缩写。
- 超过 3 个市场时，其余只在 HUD“市场”分页显示。
- 动作同一时刻每柜台只演一件，队列超过 6 件只更新数字；计息只跳利率牌。

## 地图
- 金融区的借贷行采用浅色石材、四级台阶、六柱门廊、山墙和低穹顶。山墙和招牌各有静态利用率表盘。暖光高窗、门灯和屋顶金色灯带勾勒立面。
- 按材质合批，低档简化窗格和穹顶。地图总览高档 ≤280 次绘制，低档 ≤150 次绘制、≤15 万三角面。

## 实现后的调整（12-09 审查）
- 水箱高度按换算成 USDC 后的数量级差：`ratio = clamp(1 - (log10(最大存款) - log10(存款)) / 4, .18, 1)`，三只样本水箱高 3.57、2.38、1.56；利用率牌另起一行显示存款缩写（如“存款 1.94 亿 USDC”）。
- 地图外观为夜间古典银行：浅色石材、四级台阶、六柱门廊、山墙表盘徽记、暖光高窗、檐口灯带、低穹顶；按材质合批。地图总览高档 269/280、低档 148/150、低档三角面约 14.7 万。
- 场所内景高档约 118–120 次绘制、约 1.05 万三角面。
- 主网短测（12-09）：回填 4 次请求、约 32 KB、43 条事件；最近 2 小时只有 2 个市场活跃时，第 3 柜台显示“等待市场事件”。
