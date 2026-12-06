## Decisions

金店和公寓楼的专属查询与地图抽样均受每请求 36,000 字节的流式上限约束。专属查询超限时跳过该轮区块，并在流水顶部累计显示当前时段跳过的区块数。地图抽样超限时保留上一次读数。主网 30 秒观察按场所验证至少 2 轮、至多 3 次请求以及最大单次计量不超过 36,000 字节。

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
- 金价：取最近一次 Swap 的 sqrtPriceX96。两个池子的币对已核实为 cirBTC/USDC。把常量币对预置到与夜市共享的缓存，通过代币表获取小数位；解析过程中不发 RPC。
- 场景：
  - 深色木柜台、黄铜包边、玻璃柜里的金条（InstancedMesh）；
  - 背后墙上是机械翻牌金价牌，用独立翻页显示含千位分隔符和两位小数的完整价格。Swap 更新行情，流水只记录铸造、销毁、过户；
  - 三盏黄铜吊灯，嵌入式射灯打亮玻璃柜与金价牌，木格顶下方布置护墙板；
  - 侧面是保险柜和小熔炉；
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
  - 默认镜头从对街仰拍，楼体约占画面高度的 90%。窗户用 InstancedMesh 控制亮度与窗饰；
  - 成功暖光保持约三秒后渐熄，失败闪红三次，代缴纸条约四秒淡出。最后活动后十分钟内窗内留有渐暗的暖灯，跟随开启时推近刚亮起的窗；
  - 底层大堂透光；路边有搬家车的停车位。
  - 预算：≤200 draw call、≤20 万三角面。
- 失败率 = success=false 的次数 ÷ 总次数；代缴比例 = paymaster ≠ 0 的次数 ÷ 总次数。

### D3 邮局与跑腿码头
- 状态保持 `planned`。悬停卡改为：“数据核实中：合约身份与事件含义尚未核实，暂不开放”。不显示任何从这两个合约读到的数字。
