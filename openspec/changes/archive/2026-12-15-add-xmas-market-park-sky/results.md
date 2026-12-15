# 阶段 E 验收记录

## 数据与显示

| 场景 | 观测口径与行为 |
| --- | --- |
| 圣诞市集 | 复用夜市成交解码、五分钟排序和十分钟收摊逻辑。合并地图抽样与夜市近期快照，按交易哈希及日志序号去重。金字塔读取滑动一分钟内已观测的成交，木牌显示覆盖情况。近场最多每二十五秒尝试一次既有快照服务，沿用原始成交列表和详情。 |
| 公园 | 冰场每十秒采样当前块高，滑冰者对应最近六十秒的独立地址。每五百笔实时转账滚一球，三球成一个雪人。版本化本地记录包含转账累计、最近二十四个雪人的本地日期及主轮询区间终点，用于重载去重。 |
| 港口 | 只针对码头本次新覆盖的原始流动性日志改变船队。已识别 USDC 币对用蓝灯，EURC 用金灯，其他或未知币对用白灯。驶离的船也计入三十艘上限。 |
| 天空 | 城市既有单分钟纪录触发四十秒绿紫极光。更高的转账让旧星飞往灯塔，详情保留旧星原始交易链接。主显节本地零点后，金星从树顶升起并迁往金店上空。 |
| 场所内景与声音 | 夜市仅在已进场且节日开启时动态导入室内陈设。节日状态变化、自然退场或离场会解除陈设。市集铜管和冰场钢片琴随镜头距离调节，与背景颂歌共享混响、用户开关和二十四声上限。 |

冰场乐句取自柴可夫斯基《胡桃夹子》组曲 Op. 71a，以 WebAudio 合成。参考 [公有领域管弦总谱](https://imslp.org/wiki/Nutcracker_Suite_(Tchaikovsky%2C_Pyotr_Ilyich))。

## 截图

截图由离线场景验收生成。验收数据使用测试夹具和明确注入的事件。

| 场景 | 截图 |
| --- | --- |
| 圣诞市集外景 | [木屋与金字塔](../../../output/city-map-e2e/xmas-market-exterior.png) |
| 圣诞市集内景 | [成交摊位与室内陈设](../../../output/city-map-e2e/xmas-market-interior.png) |
| 公园 | [冰场与块高冰痕](../../../output/city-map-e2e/xmas-park-rink.png)、[雪人与本地历日木牌](../../../output/city-map-e2e/xmas-park-snowman.png) |
| 港口 | [彩船与货轮桅杆灯串](../../../output/city-map-e2e/xmas-harbor-parade.png) |
| 天空 | [纪录极光](../../../output/city-map-e2e/xmas-aurora.png)、[换星流星](../../../output/city-map-e2e/xmas-meteor.png)、[三王金星](../../../output/city-map-e2e/xmas-three-kings-star.png) |

## 验证

- 阶段 E 新增二十项单测。连同夜市、码头、节日历、颂歌和午夜演出相关回归，共七十五项通过。命令为 `perl -e 'alarm shift; exec @ARGV' 120 node --max-old-space-size=4096 --test --test-timeout=60000 --test-concurrency=1 tests/xmas-{market,park,harbor,sky,season,carol-audio,clock-midnights}.test.mjs tests/venue-{bazaar,dock}.test.mjs`。
- `openspec validate add-xmas-market-park-sky --strict`、相关文件的 `node --check` 和 `git diff --check` 通过。
- 三百秒限时的 `npm run build` 与 `node tools/check-bundle.mjs` 通过。分块检查验证市集室内陈设在节日进场时单独加载。
- 阶段 E 独立构建的节日按需资源为 87.666 kB gzip。E/F 联合验收构建为 109.410 kB gzip，设计参考线为 180 kB。公园和港口使用项目已有的几何与路径计算，流星直接计算二次曲线，阶段 E 独立首包为 212.097 kB gzip，对照基线增加 2 B。联合首包和地图门控预算覆盖体育场入口、声音接线、码头样本转发及节日资源索引。
- 离线浏览器验收使用 `CITY_E2E_PORT=8963 CITY_E2E_FILTER='节日季' perl -e 'alarm shift; exec @ARGV' 900 node --max-old-space-size=4096 tests/e2e-city.mjs`。需要只复测本阶段时，将过滤值设为 `节日季 E`。
- 最终联合端到端验收十五项全部通过，其中阶段 E 新增四项，既有节日用例八项，并行阶段 F 三项。市集成交详情保留原始数据，音频用例在浏览器内验证了相机距离切换及关音乐后的零发声状态。公网请求放行数为零。
- 已逐张检查本阶段的八张截图。最终测试退出后通过 `ps` 和 `lsof` 核实 Node 与 Chromium 测试进程均已退出，8963 端口已释放。
