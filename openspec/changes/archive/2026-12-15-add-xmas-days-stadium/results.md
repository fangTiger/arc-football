# 阶段 F 验收记录

- 平安夜当地 18:00 开启雪橇追踪。统计合并近一小时灯塔大额转账快照与本页观测，按交易哈希及日志索引去重。下一站取自城市演出的同一调度逻辑。
- 圣诞清晨使用城市积雪与树下的已观测转账。最多 120 盒，礼物签沿用原始交易明细。钟楼复用本地关注列表及既有的离开期间收款回顾。
- 体育场随城市积雪切换场地和橙色球，节礼日终场沿用比赛引擎的比分。进球沿用大档演出，内景叠加雪炮及手铃。议事厅通过两个区块时间下界计算圣诞日出块数，每网络及当地时间区间缓存一个会话结果。
- 十二日礼物按本地日期累积，事件效果复用对应场所的观测。元旦铜牌复用已核实的相邻区块，第十二夜逐圈熄灯并轮播浏览器本地记录，1 月 6 日复用本季金星演出，1 月 7 日按季节状态卸载。到访记录沿用季末三十天清理机制。
- 原有 `/api/recent` 快照按场所覆盖。追踪口径明确显示灯塔的大额转账快照与本页 USDC 观测。缺少可信原始数据时，界面保留待核实或空观测状态。
- 阶段 E/F 并行工作树的基线首包为 212.095 kB gzip。保留冬季体育场、十二日布置和面板的按需分块，为节日门控、声音入口、预取索引及地图接线分别调增首包预算 0.700 kB 与地图预算 1.200 kB gzip。
- 关键截图位于 `output/city-map-e2e/`。

| 场景 | 截图 |
| --- | --- |
| 平安夜追踪 | `xmas-f-eve-tracker.png` |
| 圣诞礼物签、关注地址长袜 | `xmas-f-christmas-gift.png`、`xmas-f-christmas-stockings.png` |
| 节礼日感谢箱、清扫白线与橙球、进球雪炮 | `xmas-f-boxing-thanks.png`、`xmas-f-stadium-orange-ball.png`、`xmas-f-stadium-snow-cannon.png` |
| 元旦铜牌与播报 | `xmas-f-new-year.png` |
| 钟楼十二日页与第十二夜 | `xmas-f-twelve-calendar.png`、`xmas-f-twelfth-night.png` |

## 验证结果

- `openspec validate add-xmas-days-stadium --strict` 通过。
- `perl -e 'alarm shift; exec @ARGV' 120 node --max-old-space-size=4096 --test --test-timeout=60000 tests/xmas-days.test.mjs`，6 项通过。
- `perl -e 'alarm shift; exec @ARGV' 300 node --max-old-space-size=4096 --test --test-concurrency=2 --test-timeout=60000 tests/*.test.mjs`，1371 项通过。
- `CITY_E2E_PORT=8964 CITY_E2E_FILTER='节日季' perl -e 'alarm shift; exec @ARGV' 900 node --max-old-space-size=4096 tests/e2e-city.mjs`，15 项通过。阶段 F 使用明确的区块与转账夹具，覆盖平安夜、圣诞清晨、节礼日、元旦、第十二夜和 1 月 7 日。
- `npm run build` 在 300 秒和 Node 4 GB 堆限制内完成，`node tools/check-bundle.mjs` 通过。首包 JavaScript 为 212.640 kB gzip，地图静态 JavaScript 为 433.818 kB gzip，节日按需资源为 109.410 kB gzip。
- `git diff --check` 通过。进程和端口检查确认测试结束后无残留的 Node 测试进程、Playwright 浏览器或 8964 监听。
