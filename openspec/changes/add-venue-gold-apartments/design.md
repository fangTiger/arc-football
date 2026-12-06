## Decisions

### D1 金店
- 专属查询：
  - 地址：cirBTC `0x171a4217…`，只按地址过滤；
  - 加上 Swap v3（`0xc42079f9`），地址为 2 个已核实的 cirBTC/USDC 池子：`0x82916bee…`、`0x86a68d86…`。
  - 合并为 1 个过滤条件 `{ address: [cirBTC, 池子1, 池子2] }`（不限 topic），每轮 1 个请求，金店内每 12 秒 1 轮。解析时，cirBTC 地址只取 Transfer、Mint、Burn，池子地址只取 Swap v3，其余丢弃。
  - 12-06 夜市验收时发现：令牌桶全局约 30 次/分，常驻已用约 24 次/分，所以每个场所每轮只能发 1 个请求，间隔 12 秒。
- cirBTC 是 8 位小数。
  - 铸造：Mint（`0xab8530f8`），或 from 为零地址的 Transfer；
  - 销毁：Burn（`0xcc16f5db`），或 to 为零地址的 Transfer；
  - 两者按 ref 去重。
- 过户：from 和 to 都不是池子、不是零地址，且金额 ≥0.1 cirBTC。
- 金价：取最近一次 Swap 的 sqrtPriceX96。币对和小数位来自夜市的币对缓存（同一模块）；缓存没有时，按需 `eth_call` 读 `token0()`。
- 场景：
  - 深色木柜台、黄铜包边、玻璃柜里的金条（InstancedMesh）；
  - 背后墙上是机械翻牌金价牌，侧面是保险柜和小熔炉；
  - 店员复用 `createWorker`。
  - 预算：≤220 draw call、≤20 万三角面。

### D2 公寓楼
- 专属查询：EntryPoint v0.7 `0x00000000…da032`，只按地址过滤，公寓楼内每 12 秒 1 次（约 4 KB）。
- 事件：
  - `UserOperationEvent(bytes32 indexed userOpHash, address indexed sender, address indexed paymaster, uint256 nonce, bool success, uint256 actualGasCost, uint256 actualGasUsed)`；
  - `AccountDeployed(bytes32 indexed userOpHash, address indexed sender, address factory, address paymaster)`；
  - `BeforeExecution` 只计数。
- 窗户位置：
  - 地址哈希 → (楼层, 列)，立面 40 层 × 15 列 = 600 扇窗；冲突时线性探测；
  - 超过 600 个账户时，按最近活跃时间轮换最旧的一扇；
  - 同一地址在本页内位置不变。
- 场景：
  - 镜头在对街，仰视一栋高层公寓的立面，窗户是 InstancedMesh，亮度单独控制；
  - 底层大堂透光；路边有搬家车的停车位。
  - 预算：≤200 draw call、≤20 万三角面。
- 失败率 = success=false 的次数 ÷ 总次数；代缴比例 = paymaster ≠ 0 的次数 ÷ 总次数。

### D3 邮局与跑腿码头
- 状态保持 `planned`。悬停卡改为：“数据核实中：合约身份与事件含义尚未核实，暂不开放”。不显示任何从这两个合约读到的数字。
