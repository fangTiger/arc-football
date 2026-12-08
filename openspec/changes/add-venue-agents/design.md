# Design: 代理人事务所

## 合约与事件（主网，Arc 官方合约地址页）
- IdentityRegistry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`（ERC-721）：
  - `Registered(uint256 indexed agentId, string tokenURI, address indexed owner)`，topic0 前缀 `0xca52e62c`（12-09 实测）
  - `MetadataSet(uint256 indexed agentId, string indexed indexedKey, string key, bytes value)`，前缀 `0x2c149ed5`
  - `MetadataUpdate(uint256 _tokenId)`（ERC-4906），前缀 `0xf8e1a15a`
  - 同一笔里还有 ERC-721 `Transfer`（铸造），不另计，避免与 Registered 重复。
- ReputationRegistry `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63`：全部事件都算“评价”类。topic0 按实现时从合约字节码或已知 ABI 核对；识别不了的记为“其他声誉事件”。
- ValidationRegistry `0x8004Cc8439f36fd5F9F049D9fF86523Df6dAAB58`：一并读取，归入“验证”，主网目前为 0。
- 查询：`{ address: [Identity, Reputation, Validation] }`，不加 topic 过滤，本地按 topic0 分类，丢弃 Transfer/Approval。
- 完整 topic0 由实现时用 keccak256 计算，并用主网样本核对。

## 场景
- 机位：从大厅入口斜看，前景取号机，中景 3 个窗口和叫号屏，背景是档案墙。
- 档案墙：8×12 抽屉网格，每格是一个发光小面板，按登记顺序点亮；满了以后滚动替换最旧的。
- 小机器人：方头圆身的简单造型（Box 与 Sphere），颜色由 agentId 决定，排队走到对应窗口，办完离开。同一时刻最多 8 个。
- 叫号屏：显示“请 #agentId 到 1 号窗口”。
- 只用首包已有的 THREE 几何类；高档 ≤220 次绘制、≤20 万三角面。

## 批量提示
- 同一 owner 在 60 秒内登记 ≥5 个，这些登记标记为 `batch`。档案墙上它们的抽屉用灰色，记分牌显示“疑似批量登记 n”。
