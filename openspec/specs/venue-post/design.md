# 邮局技术设计

> 来自变更 2026-12-07-add-venue-post

### Context

与夜市、钥匙铺、金店、公寓楼相同：邮局的数据不在常驻总线 L0 中，走 VenueKit 的专属查询 `liveQuery` 和地图抽样 `mapSample`。字段定义全部来自 Sourcify 已验证的 FundsManagement 源码。

### Decisions

### D1 数据源（已核实）
| 合约 | 地址 | 事件 |
|---|---|---|
| FundsManagement（代理） | `0xc1db5b459bbaf9aedb52e71937566856fee67c4a` | OutgoingTransactionProcessed `0x3b82ed17e636ef640e09686b7ce8c33e66435a7881426bf859c95b838108ac42`、IncomingTransactionProcessed `0x9f767eb2dcbb0e39d85424879fb9d0820808be50b2b1035f150d672fbfaa1be0` |
| Accounts（代理） | `0xd1712d826e8cbd0208da1f10d8a85484c2c77564` | UserAccountCreated(bytes16 parentEntity, address owner)，topic0 在实现时从 ABI 算出并写进单测 |
| AnimusSettler（委托单） | `0x03a13352ef67977d1601ec1276e9bc27c0ee7b75` | IntentOpened(bytes32 indexed id, uint8 indexed intentType, address indexed user, bytes intentData)，topic0 `0x33ad71bd…`（完整值在实现时从 ABI 算出） |

出入账事件的字段（无 indexed，data 共 320 字节）：
`transactionID bytes16, operationID bytes16, transactionType bytes32（右补零的 ASCII）, transactionCurrency bytes3（ISO 4217）, transactionToken address（几乎都是 0x0，表示“逻辑币种”）, transactionAmount uint256（法币，18 位小数）, wallet address, token address, tokenAmount uint256（18 位小数）, createdAt uint256（毫秒）`。

- 金额以 `transactionAmount` + `transactionCurrency` 为准（法币），不换算成 USDC；结算代币（AEUR、AUSD、AGBP）只出现在详情的技术细节里。
- `transactionType` 归类：
  - 刷卡：`Card-Debit-POS`、`Card-Credit-POS`；
  - 网购：`Card-*-ePOS`；
  - ATM：`Card-Debit-ATM`；
  - 银行转账：`BT-*`；
  - 推送到卡：`OCT-*`；
  - 入金：`OnRamp-*`；
  - 其他：原文保留，用 textContent 显示。
- 币种只接受 3 个大写 ASCII 字母，否则归为“其他”。邮袋固定 4 个：EUR、USD、GBP、其他；邮戳上印真实代码。

### D2 读取预算
- **liveQuery**：
  - 1 个合并过滤条件：address = [FundsManagement, Accounts]，topic0 ∈ {Out, In, UserAccountCreated}；
  - 12 秒一轮，单次 ≤36 KB，超出就跳块（沿用 VenueKit 规则）。
- **告示板**：每 120 秒 1 次，过滤条件为 address = AnimusSettler，topics = [[IntentOpened], null, [1, 2, 3, 5, 6, 7, 9 编码成 32 字节]]（topic[1] 为意图 ID，按 topic[2] 的 intentType 排除返现 4），区块范围 ≤200，单次 ≤36 KB。只计数，不解码 intentData。
- **回填**：最近 10 分钟，严格 ≤120 KB、≤4 个请求。
- **地图抽样** `mapSample`：每 120 秒轮转时 1 次，近 20 块，只计出入账笔数。
- 实测参考：2000 块平时约 130 KB，高峰约 450 KB。

### D3 场景
- 邮局大厅：
  - 前景是分拣台，中景是 4 个币种邮袋，左墙是信格墙和新信箱，右侧是“后台柜台”告示板，背景是大窗外的夜街。
  - 背景活动：分拣员持续分拣，排队寄信的人，邮递员进出，遵守 ambient 规范。
- 交易角色：信件带光圈，点开看详情。
- 高档 ≤220 draw call、≤22 万三角面。
- 声音：盖章“咚”、信件滑落、邮袋落地。

### D4 隐私和品牌
- 详情卡字段：类型、方向（寄出/收到）、币种、金额、时间（createdAt 换算为本地时间，精确到秒）、区块。
- “技术细节”折叠：交易哈希、结算代币和数量、数据来源说明。
- 不显示 wallet、owner、user 等地址，也不进入地址查询。
- 报告里没有任何地址。
- 场景招牌只写“邮局 / POST OFFICE”。

## 地图外观（邮政大楼）
- 代码：`src/venue/post/exterior.js` 的 `buildPost`，经 `src/world/exteriors.js` 注册（旧 `places.js` `post()` 已删除）；风格遵循 F 方案。
- 体量：深色石砌大楼，粗石基座、两层巨型拱窗（暖光、分格），中央凸出门楼配大台阶、一对暖金灯柱、深门洞与“邮局 / POST OFFICE”招牌，两侧原创小邮筒；深色斜坡屋顶带一排暖光老虎窗，檐口暖金灯线。最高点约 44.40 米（旧 19.59 米）。
- 塔亭：深色石墙，四面暖金细竖梃 `塔亭分格`，格内低亮度光板 `塔亭光板`（中央一格略亮），金色压顶与细灯线。
- 动画：`信封徽灯`（原创信封剪影 + 暖金描边 + 淡柔光）缓慢呼吸，只在近景更新，减少动态效果时定格。
- 约束：anchor (0,22,0)、hub (0,5,13)、frontage 15.9（门前人流位置）不变；聚焦相机距注视点约 143 米。
