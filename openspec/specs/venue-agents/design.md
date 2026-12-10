# Design: 代理人事务所

## 合约与事件（Arc 主网）

2026-12-09（北京时间）通过 Arc 官方公共 RPC 实测。区块 `35297801–35327800` 共 30,000 块，按连续三个 10,000 块页面读取，响应分别为 189,599、180,885、185,291 B。用 viem `keccak256(toHex(signature))` 计算标准候选 topic0。声誉和验证候选来自 [ERC-8004 草案](https://eips.ethereum.org/EIPS/eip-8004)。

| 注册表 | 规范签名 | topic0 | 30,000 块 | 最近 30 分钟 |
| --- | --- | --- | ---: | ---: |
| 身份 | `Registered(uint256,string,address)` | `0xca52e62c367d81bb2e328eb795f7c7ba24afb478408a26c0e201d155c449bc4a` | 126 | 15 |
| 身份 | `MetadataSet(uint256,string,string,bytes)` | `0x2c149ed548c6d2993cd73efe187df6eccabe4538091b33adbd25fafdb8a1468b` | 251 | 29 |
| 身份 | `MetadataUpdate(uint256)` | `0xf8e1a15aba9398e019f0b49df1a4fde98ee17ae345cb5f6b5e2c27f5033e8ce7` | 126 | 15 |
| 身份 | `URIUpdated(uint256,string,address)` | `0x3a2c7fffc2cba7582c690e3b82c453ea02a308326a98a3ad7576c606336409fb` | 0 | 0 |
| 身份 | `Transfer(address,address,uint256)` | `0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef` | 251 | 29 |
| 身份 | `Approval(address,address,uint256)` | `0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925` | 0 | 0 |
| 身份 | `ApprovalForAll(address,address,bool)` | `0x17307eab39ab6107e8899845ad3d59bd9653f200f220920489ca2b5937696c31` | 0 | 0 |
| 声誉 | `NewFeedback(uint256,address,uint64,int128,uint8,string,string,string,string,string,bytes32)` | `0x6a4a61743519c9d648a14e6493f47dbe3ff1aa29e7785c96c8326a205e58febc` | 4 | 1 |
| 声誉 | `FeedbackRevoked(uint256,address,uint64)` | `0x25156fd3288212246d8b008d5921fde376c71ed14ac2e072a506eb06fde6d09d` | 0 | 0 |
| 声誉 | `ResponseAppended(uint256,address,uint64,address,string,bytes32)` | `0xb1c6be0b5b8aef6539e2fac0fd131a2faa7b49edf8e505b5eb0ad487d56051d4` | 0 | 0 |
| 声誉 | 其他声誉事件 | 未匹配已知签名 | 0 | 0 |
| 验证 | `ValidationRequest(address,uint256,string,bytes32)` | `0x530436c3634a98e1e626b0898be2f1e9980cc1bd2a78c07a0aba52d0a48a5059` | 0 | 0 |
| 验证 | `ValidationResponse(address,uint256,bytes32,uint8,string,bytes32,string)` | `0xafddf629e874ccc3963b6a888c477bd464a6c8525024fc88759ea3b2326349ae` | 0 | 0 |

初次回填与实时查询使用三注册表地址列表：

- IdentityRegistry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`
- ReputationRegistry `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63`
- ValidationRegistry `0x8004Cc8439f36fd5F9F049D9fF86523Df6dAAB58`

本地丢弃 `Transfer`、`Approval` 与 `ApprovalForAll`。登记所有者来自 `Registered` 的索引字段。缺少确定编号的事件仅展示类型，详情用短横线标出缺失字段。只有 ERC-4906 的单个定长编号来自事件数据区。页面不调用 `tokenURI`、元数据读取方法或任何链外 URI。

最近 30 分钟的估算范围为 `35324724–35327800`（邻近 1,000 块实测 0.585 秒/块）。响应为 65,618 B，分类后有 15 条登记、44 条资料变更和 1 条评价，15 条登记可填满 15 格档案。应用分小页从最新向前回填，在 80,000 B、4 次 RPC 的共同预算内读取。登记少于 10 条且仍有余量时，向前最多补查 90 分钟的 `Registered`，只扩大档案可回看的范围。实时每 15 秒轮询，地图沿用共享抽样器，每次只查询最近 30 块。

### 单页实况验收

2026-12-09 北京时间约 02:26，1440×900 高档直达事务所，约 19 秒完成。区块 `35325935–35329207` 的回填总计 68,752 B、3 次请求，识别 62 条事件，档案墙点亮 15 格。当前整点时段显示 13 条登记、39 条资料变更、1 条评价，验证和疑似批量登记均为 0。首轮实时查询到区块 `35329241`，响应 37 B，无新事件。高档 129 次绘制、6,142 个三角面。

## 场景
- 机位从入口斜看，左侧取号机和档案墙与右侧窗口同屏。冷白顶灯照大厅，窗口用暖色灯条。地面纹理绘制石材分缝和柔和反光。
- 档案墙：8×12 抽屉网格，每格是一个发光小面板，按登记顺序点亮；满了以后滚动替换最旧的。
- 小机器人：方头圆身的简单造型（Box 与 Sphere），颜色由 agentId 决定，排队走到对应窗口，办完离开。同一时刻最多 8 个。
- 实时登记优先占用机器人名额，超额的事件直接更新档案和计数。1 号窗口叫号屏显示“请 #agentId 到 1 号窗口”。批量积压时以最多 8 个机器人为上限。
- 只用首包已有的 THREE 几何类。离线高档验收在 8 台机器人同时排队和走动时测得 217 次绘制、15,646 个三角面。

## 批量提示
- 同一 owner 在 60 秒内登记 ≥5 个，这些登记标记为 `batch`。档案墙上它们的抽屉用灰色，记分牌显示“疑似批量登记 n”。

## 地图外观（代理人办公楼）
- 代码：`src/venue/agents/exterior.js` 的 `buildAgents`；风格遵循 F 方案。
- 体量：深色办公楼，楼角暖金竖向灯线与层间细横线，两层高玻璃门厅透暖光，深色雨棚带暖金边、台阶与光池；楼顶信标天线冠（暖金灯环 + 细天线 + 暖白信标）。最高点约 56.54 米（旧 27.68 米）。
- 档案墙：正面 8 列 × 11 行 `档案墙` 实例化格子，深色框内为发光档案卡（暖白为主、少量青），常态约一半亮起；近景时逐格点亮再缓慢回落（每帧只改少量实例颜色），减少动态效果时定格。
- 机位：相机位于左前方，距注视点约 143 米，越过右前方邻楼看到门厅；测试以射线对城市楼块包围盒求交，保证门厅、台阶和招牌视线不被遮挡。
