# Change: 夜市与钥匙铺（不夜城第八期）

## Why

DEX 成交与授权是 Arc 上数量最大的两类“日常活动”。12-06 摸底（`log/phase8-spike_2026-12-06.log`，300 块约 151 秒）：
- **DEX 成交**：v4 式池管理器约 45 笔/分，v3 式池子约 68 笔/分，合计约 100 KB/分；
- **授权**：Permit2 约 10 次/分，USDC 约 1.6 次/分，合计约 8 KB/分。

这些量太大，不能进常驻查询。设计文档的做法是“进场全量、地图抽样”：只有用户在场所里时才查全量，地图上低频抽样。设计依据：`docs/plans/2026-12-05-city-venues-detail-design.md` §4.3、§4.4。

签名已用 keccak 核对：
- v4 式 `Swap(bytes32 id, address sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)`，`0x40e9cecb`；
- v3 式 `Swap(address sender, address recipient, int256 amount0, int256 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick)`，`0xc42079f9`；
- ERC-20 `Approval`，`0x8c5be1e5`；
- Permit2 `Approval(address owner, address token, address spender, uint160 amount, uint48 expiration)`，`0xda9fa7c1`；
- v4 式池子的币对：按需读 1 笔成交的收据，从 Transfer 日志识别（Initialize 查询受区块范围上限限制，不可行）。

## What Changes

- **VenueKit 新增场所专属查询**：
  - 场所声明 `liveQuery: { filters, intervalMs }`，只在场所处于前台时运行，挂起即停；
  - 走同一个令牌桶，用独立的 `venue` 优先级（低于 L0），被限流时跟随全局降级；
  - 地图上声明 `mapSample: { filters, everyMs, blocks }`，低频抽样（每 120 秒读最近 20 块），只用来驱动地图上的热度。
- **夜市开放（`live`）**：
  - 场景是灯笼街，摊位 = 池子（v3 式按池地址，v4 式按 poolId）；
  - 规则：
    - 灯笼亮度 = 最近 1 分钟的成交笔数；摊前人潮 = 独立地址数（有上限）；
    - 每笔成交一颗火花，买入基础资产暖色，卖出冷色；
    - 招牌价格由 sqrtPriceX96 换算；
    - 新 poolId 搭临时摊位，10 分钟无成交就收摊；
    - 摊位每 5 分钟按热度重排；
  - 币对：v3 式池子按需 `eth_call` 读 `token0()`、`token1()`，v4 式按需读 1 笔成交收据。命中缓存即显示，未命中先显示池编号，由后台识别后更新；
  - 白名单代币（USDC、EURC、cirBTC、WETH）显示名称，其他只显示地址缩写，不展示 meme 代币名；
  - 周期“一夜”30 分钟，生成“夜市榜单”。
- **钥匙铺开放（`live`）**：
  - 场景是老式钥匙铺；
  - 规则：
    - 每次授权磨一把钥匙挂上墙：齿数 = 额度的数量级，钥匙环颜色 = 代币；
    - 无限授权磨出发红光的“万能钥匙”，并亮起通用安全提示；
    - 额度为 0 是“钥匙回收”；
    - Permit2 的到期时间显示为沙漏；
    - 被授权方墙：最常被授权的合约挂成门牌，已知合约显示角色；
  - 周期 30 分钟，生成“安全小报”；
  - 联动：被授权方是 FxEscrow 时，汇兑所门口亮“有人准备换汇”；是 DEX 时，夜市对应摊位亮一下（经城市总线广播 `keys.hint`）。
- 声音：
  - 夜市：人声鼎沸（随热度变化）、火花噼啪；
  - 钥匙铺：磨钥机、钥匙叮当。
- 不写未核实的协议名或部署方，不构成交易建议；安全提示只讲通用风险，不点名任何地址“危险”；只做桌面网页端。

## Capabilities

### New Capabilities
- `venue-bazaar`：夜市的数据、规则、周期与榜单、HUD、场景、声音、调试。
- `venue-keys`：钥匙铺的数据、规则、周期与小报、联动、HUD、场景、声音、调试。

### Modified Capabilities
- `venue-kit`：新增「场所专属查询与地图抽样」。
- `city-map`：「场所状态与进入」中夜市与钥匙铺改为 `live`。

## Impact

- 网络：
  - 常驻不变；
  - 地图抽样每 120 秒 1 次（夜市与钥匙铺轮流，各 240 秒 1 次），每次使用 1 个合并过滤条件；
  - 夜市与钥匙铺各每 12 秒 1 次（降级时每 24 秒 1 次），每次使用 1 个合并过滤条件；
  - 后台按需用 `eth_call` 或 `eth_getTransactionReceipt` 读币对，结果缓存，每 30 秒最多发出 8 次币对识别请求。
- 代码：`src/venue/define.js`（liveQuery 和 mapSample）、新增 `src/venue/bazaar/` 与 `src/venue/keys/`、`registry.js`、`catalog.js`、`places.js`。
