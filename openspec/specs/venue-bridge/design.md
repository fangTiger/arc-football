## Context

- 城市总线每轮只发一次 `eth_getLogs`（3 个地址、9 个 topic0），已经接近单次 10 个 topic0 的上限。
- 12-06 小数据量摸底（`log/bridge-spike_2026-12-06.log`）：2,000 块约 1,014 秒，4 个跨链合约共 101 条日志、61 笔交易、115 KB。

  | 合约 | 事件 | topic0 | 条数 |
  |---|---|---|---|
  | TokenMessengerV2 | `DepositForBurn(address indexed burnToken,uint256 amount,address indexed depositor,bytes32 mintRecipient,uint32 destinationDomain,bytes32 destinationTokenMessenger,bytes32 destinationCaller,uint256 maxFee,uint32 indexed minFinalityThreshold,bytes hookData)` | `0x0c8c1cbd…` | 15 |
  | TokenMessengerV2 | `MintAndWithdraw(address indexed mintRecipient,uint256 amount,address indexed mintToken,uint256 feeCollected)` | `0x50c55e91…` | 19 |
  | MessageTransmitterV2 | `MessageSent(bytes message)` | `0x8c526166…` | 17 |
  | MessageTransmitterV2 | `MessageReceived(address indexed caller,uint32 sourceDomain,bytes32 indexed nonce,bytes32 sender,uint32 indexed finalityThresholdExecuted,bytes messageBody)` | `0xff48c13e…` | 22 |
  | GatewayWallet | `GatewayBurned(address indexed token,address indexed depositor,bytes32 indexed transferSpecHash,uint32 destinationDomain,bytes32 destinationRecipient,address signer,uint256 value,uint256 fee,uint256 fromAvailable,uint256 fromWithdrawing)` | `0x12ee2719…` | 15 |
  | GatewayWallet | `Deposited(address indexed token,address indexed depositor,address indexed sender,uint256 value)` | `0x4174a943…` | 4 |
  | GatewayWallet | `BatchProcessed(bytes32 indexed,address indexed,address indexed)` | `0x8e987887…` | 8 |
  | GatewayMinter | `AttestationUsed(address indexed token,address indexed recipient,bytes32 indexed transferSpecHash,uint32 sourceDomain,bytes32 sourceDepositor,bytes32 sourceSigner,uint256 value)` | `0xbb312ce0…` | 1 |

  - 签名都用 keccak256 逐个核对过，参数名参考 Circle 公开合约；`BatchProcessed` 的参数含义留到金库那一期再核实。
  - `DepositForBurn` 的 `burnToken` 和 Gateway 的 `token` 用于确认代币是 USDC。
- CCTP 域表（Circle 官方文档，supported-chains-and-domains）：0 Ethereum、1 Avalanche、2 OP Mainnet、3 Arbitrum、5 Solana、6 Base、7 Polygon PoS、8 Sui、9 Aptos、10 Unichain、11 Linea、12 Codex、13 Sonic、14 World Chain、15 Monad、16 Sei、17 BNB Smart Chain、18 XDC、19 HyperEVM、21 Ink、22 Plume、25 Starknet、26 Arc、27 Stellar、28 EDGE、29 Injective、30 Morph、31 Pharos、32 Cronos、33 Plasma、37 X Layer。另有 4 Noble（仅 V1）。
- 快慢档（官方 finality 文档）：`minFinalityThreshold` ≤1000 为快速，≥2000 为普通；1001–1999 文档没有定义，按普通处理，详情卡标“未定义档位”。

## Goals / Non-Goals

**Goals:**
- 每辆车都对应一笔 Arc 上真实的跨链记录。
- 造币厂的原因识别改为零额外请求。
- 常驻请求增幅不超过约 25%。

**Non-Goals:**
- 不读对端链，不做跨链追踪。
- 不做金库的存款和批处理玩法（事件先分类，第 7 期再用）。
- 不做手机专属布局，也不做降级。
- 灯塔联动留到第 5 期。

## Decisions

### D1 跨链查询：只按地址过滤，每 2 轮查一次
- 备选 A：再加一组 topic0 查询（6 个 topic），字节最少，但要维护两份 topic 表；而且金库那一期还要加 2 个 topic。
- 备选 B（采用）：4 个地址不加 topic 过滤。多读的只有 `MessageSent`，约 1 条/分、约 0.6 KB/条；以后金库需要的事件已经包含在内，不用再改查询。
- 频率：每 2 轮主轮询查一次（等级 0 时约 12 秒），独立游标 `bridgeCursor`。区块差超过 60 块时只查最近 60 块，跳过的块数累计到 `skippedBridgeBlocks`。
- 令牌：跨链查询单独申请 1 个令牌，优先级与主轮询相同（L0）；降级时跟随主轮询的等级，间隔仍为主轮询的 2 倍。
- 广播：跨链日志与主轮询日志走同一个 `city:events` 广播；复合事件按交易聚合时，可以跨批次等待 1 个跨链周期（见 D3）。

### D2 解析与复合事件 `bridge`
| 方向 | 协议 | 源事件 | 金额 | 对端域 | 快慢档 | 发送方 / 接收方 |
|---|---|---|---|---|---|---|
| 转出 | cctp | DepositForBurn | `amount` | `destinationDomain` | `minFinalityThreshold` | `depositor` / `mintRecipient`（bytes32 → 地址；非 EVM 链显示原始 32 字节缩写） |
| 转入 | cctp | MintAndWithdraw + 同一交易的 MessageReceived | `amount`（即接收方实际铸到的金额；`feeCollected` 是另一笔单独铸给手续费接收方的，详情卡单列；12-06 用真实样本核对） | `sourceDomain` | `finalityThresholdExecuted` | `sender`（bytes32）/ `mintRecipient` |
| 转出 | gateway | GatewayBurned | `value`（另列 `fee`） | `destinationDomain` | — | `depositor` / `destinationRecipient` |
| 转入 | gateway | AttestationUsed | `value` | `sourceDomain` | — | `sourceDepositor` / `recipient` |

- 车型：CCTP 普通为货车，CCTP 快速为跑车，Gateway 为运钞车。
- 转入时如果有 MintAndWithdraw 而缺 MessageReceived，来源域显示“未知”，车型按普通处理，并记 `partial: true`。
- 金额 6 位小数（USDC）。`burnToken`、`mintToken`、`token` 不是 USDC 时，事件照常分类，但不生成车辆，只计数 `nonUsdc`。

### D3 造币厂原因自动识别
- `assemble` 在同一批日志内配对：同一交易里有 `bridge`，就给 `mint` / `burn` 写上 `reason`。
- 跨批次：主轮询比跨链查询先读到铸造时，铸造先以 `reason:'pending'` 广播；跨链批次到达后，总线补发 `{kind:'supply.reason', ref, reason, evidence}`。跨链游标越过该块后仍没有配对的，补发 `reason:'other'`。
- 造币厂订阅 `supply.reason`，更新流水和传送带；删掉 `createReasonQueue` 和 receipt 读取。`classifyReason` 保留，供回填数据复用。

### D4 车道与周期
- 车道：按最近 1 小时各对端链的车次排名，前 5 条链各占一条车道，其余并入“其他链”。每 10 分钟按真实时钟重排一次，重排时灯牌翻转。转入转出共用车道，分上下行。本链域 26 使用独立通道，不参与外链排名。整十分钟确定新排名，变动车道保留原灯牌到正在通行的车辆通过道闸，然后翻牌并放行排队车辆。
- 通行时段：60 分钟，按整点对齐。报表包括：航线图（各链进出金额）、进城和出城前 5 名、净流入、三种车型占比、最忙的一分钟。

### D5 场景
- 场景是一处室外场所：桥头收费站，用夜景和车灯光带来表现。
  - 6 个收费亭共用钢结构顶棚，配筒灯、灯带和双语招牌。车道灯牌显示链名、双向箭头和车次。本链使用侧通道；
  - 桥面双向车流：每辆车是简模加车灯和尾灯，用 InstancedMesh；
  - 远景：斜拉桥塔和缆索、海面反射（复用地图的海面材质）、薄雾。桌面高档的对岸由 `tools/venue-plate/coast.py` 生成：岸线函数 `edge(x)`、堤岸、滨海路、入城大道、临街楼和八排逐层升高的楼群，整体放进背景图。低档仍是小岛灯簇。
- 控制室：收费站旁一间玻璃房，大屏是航线图（Canvas 纹理，实时重绘）。值班员复用 `createWorker`。
- 车辆动画：转入从岛上开进收费站，抬杆后离开；转出反向。车厢里的箱子数 = min(8, ⌈log10 金额⌉)。配对铸造或销毁的车在收费站后拐进“造币厂匝道”。
- 镜头：默认机位在收费站后上方，看桥面纵深；有大车（≥100 万）时短暂跟车；拖动可小范围环视；支持“镜头跟随”开关，与造币厂共用设置键。
- 预算：高档 ≤280 draw call、≤30 万三角面，1440×900 下帧时间中位数 ≤12 ms。

### D6 地图
- `flows.js` 的桥上车流由 `bridge` 事件驱动：每辆车对应一笔跨链，方向和车型一致，去掉“示意”标注。
- 底栏的“跨链转账”数字改为实测速率。
- 配对铸造或销毁时，车辆在桥头拐向造币厂的方向；地图上只做方向示意，不画真实道路。

### D7 声音
- WebAudio 合成：车流底噪（随车次变化）、喇叭（音高按 log 金额）、抬杆“嘀”、海风。交叉淡化 600 ms，不新增音频文件。

### D8 回填的事件过滤（12-06 验收时补充）
- 常驻跨链查询仍只按地址过滤。回填改为按 topic 过滤：跨链桥取除 MessageSent 外的 7 个事件，造币厂的证据查询只取判定原因用的 5 个事件。原因是实测 30 分钟的跨链日志里 MessageSent 体积最大，不过滤时 3 个请求就到了 120 KB 上限。
- 造币厂带证据查询时按 600 块分页（2 页 × 2 个过滤条件），回填请求从 7 个降到 5 个。

## Risks / Trade-offs

- **常驻请求增加约 25%** → 跨链查询隔一轮查一次，并跟随降级；e2e 断言同步放宽。
- **MessageReceived 与 MintAndWithdraw 不配对**（摸底中 22 对 19）→ 只有 MessageReceived 的记录（非代币消息）不生成车辆，计入 `messagesOnly`。
- **bytes32 地址在非 EVM 链上不是 20 字节** → 前 12 字节全为 0 时解成 EVM 地址，否则显示 32 字节缩写，并且不提供“查地址”跳转。
- **域表会更新** → 不认识的域显示“域 N”，不报错。

## Migration Plan

- 阶段 A（数据）：registry 新增地址、事件、域表；总线跨链查询；classify、assemble 新增 `bridge` 与 `supply.reason`；造币厂删掉队列；单测与 fixtures。
- 阶段 B（场所）：场景、HUD、报表、声音、地图车流、registry 改为 `live`。
- 阶段 C（验收）：离线 e2e、主网轻量（含请求量对比）、预算、体积、notes。
- 回滚：关掉跨链查询（registry 不返回跨链地址），场所改回施工中，造币厂恢复为“待识别”。
