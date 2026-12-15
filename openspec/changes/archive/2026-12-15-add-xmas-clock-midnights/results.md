# 钟楼降临节日历与午夜演出实施结果

## 交付

- 钟楼塔冠挂四烛花环，按四个本地降临主日点亮。钟楼面板提供 24 格日历，打开往日或今日木门后可阅读知识、观测数字和链接，并聚焦对应场所。未来格只显示日期与锁定状态。今日之门以场所旁的金星标记，已开日期写入 `arc-xmas-2026`。
- 平安夜按本地午夜倒数。全城画面和雪缓降，城市音乐淡出，午夜点亮树顶星，演奏十二下大钟与八音盒《静夜》。整千块高可按真实区块哈希演奏六钟变奏。
- 跨年前一分钟开始钟楼降球。全球时区午夜由海面驳船接力，本地午夜使用驳船、港口及发射台三处发射点。正点鸣钟采用威斯敏斯特报时的四句旋律，随后敲十二下。元旦清晨提供三十秒回放。[英国议会钟声资料](https://www.parliament.uk/about/living-heritage/building/palace/big-ben/facts-figures/great-bell/) · [报时乐句谱例](https://en.wikisource.org/wiki/A_Dictionary_of_Music_and_Musicians/Cambridge_Quarters)
- 交易详情使用礼物签外观并保留原始字段。树顶星可打开附带数据口径说明的交易详情。城市引导第一行链接到钟楼日历，阶段问候和事件播报使用双语文案并保留回放前缀。关闭节日后恢复常态。

## 数据口径与交互选择

- 正文与附录 A 的防骗格日期有出入，本变更采用附录 A 的 12 月 18、20、23、24 日。实时读数从城市总线、场所采样或已有近期快照取值，界面标示来源，缺少读数时显示横线。视频使用放映厅已有目录。[Circle CCTP](https://www.circle.com/cross-chain-transfer-protocol) · [Circle Gateway](https://www.circle.com/gateway) · [FTC 礼品卡防骗资料](https://consumer.ftc.gov/consumer-alerts/2024/10/only-scammers-tell-you-buy-gift-card-pay-them)
- 铜牌每个午夜事件至多额外读取三个区块头，走城市请求桶的 `ambient` 优先级。两块相邻区块的时间戳需跨过本地零时才刻印。断线、迟到或观测覆盖不足时显示待核实。
- 全球接力弹数来自去重后的近一小时观测，每轮封顶 300 弹。本地主秀使用午夜前一分钟的已观测转账和发射台日内读数，日内读数缺失时使用已有近期快照，合计封顶 600 弹。烟花共享每秒 20 弹和每弹 40 火花上限。三十秒回放为保留降球和火花收尾，烟花封顶 350 弹。清晨迟到且快照覆盖不足时，回放按实际可用数据发射。

## 验收

- `openspec validate add-xmas-clock-midnights --strict` 通过，任务清单与变更规范已逐项核对。
- 限时 120 秒、堆内存 4096 MB的 `tests/xmas-clock-midnights.test.mjs` 单测通过 10 项。限时 300 秒的 `npm test` 通过 1345 项。新增模块及城市端到端脚本通过 `node --check`，工作树通过 `git diff --check`。
- 使用 `CITY_E2E_FILTER='节日季：' CITY_E2E_PORT=8964`，限时 900 秒、堆内存 4096 MB运行 `node tests/e2e-city.mjs`，通过 6 项。覆盖原有 3 项回归、24 格日历、礼物签的六位小数和原始字段、平安夜倒数与铜牌、跨年倒数与双铜牌、全球首轮及元旦回放。测试运行使用模拟 RPC，并目视检查日历和钟楼降球截图。
- 限时 300 秒、堆内存 4096 MB的 `npm run build` 和 `node tools/check-bundle.mjs` 通过。首包 JavaScript 为 212.099 kB gzip，地图静态 JavaScript 为 432.161 kB gzip，包含并行阶段 C 的节日按需资源合计 57.294 kB gzip。
- 使用 `ps` 和 `lsof` 确认本次 Node 与浏览器测试进程已退出，8964 端口已释放。变更保留在当前工作树。
