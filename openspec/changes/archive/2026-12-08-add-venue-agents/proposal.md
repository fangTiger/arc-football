# Change: 市政区新场所“代理人事务所”（ERC-8004）

## Why
Arc 主推“代理经济”，官方合约地址页列出了 ERC-8004 的身份、声誉、验证三个注册表。城里的售货机巷已经演了 x402 小额支付，但代理人“登记身份、更新资料、获得评价”这一面还没有场所来演。

主网 12-09 摸底，2,000 块（约 18 分钟）内 IdentityRegistry 有：
- `Registered` 9 次；
- `MetadataSet` 17 次；
- `MetadataUpdate` 9 次；
- 声誉注册表 0 次。11-19 统计过声誉反馈约 2,800 次/周。

另外，11-19 的抽样显示大量登记来自批量创建的空账户。所以界面只陈述链上事实，并写明“登记不代表真实运营”。

## What Changes
- 新场所 `agents`（代理人事务所 / Agent Registry），属市政区。
- 数据：读 IdentityRegistry 的 `Registered`、`MetadataSet`、`MetadataUpdate`，以及 ReputationRegistry 的全部事件，按 topic0 分类，主网实测 topic 见 design。
  - 只显示代理编号（agentId）、所有者地址缩写和事件类型；
  - MUST NOT 读取或显示 tokenURI、元数据键值等任何字符串内容。
  - 实时轮询 15 秒；进场回填最近 30 分钟，≤80 KB、≤4 次请求。
- 场景：夜间办事大厅。
  - 取号机和叫号屏；
  - 3 个窗口：登记、资料变更、评价；
  - 背后一面档案墙，每登记一个新代理就多一个发光抽屉；
  - 办事员一名，代理人小机器人排队办事；
  - 评价事件让评价窗口上方的星级灯闪一下。
- HUD：
  - 记分牌：登记、资料变更、评价、批量登记提示（同一所有者 1 分钟内登记 ≥5 个时显示“疑似批量登记”）、时段剩余；
  - 流水、详情卡；
  - 说明：“ERC-8004 是链上代理身份标准。登记只说明链上发生了这件事，不代表这个代理真实在运营。”
- 时段报告：登记数、资料变更数、评价数、批量登记占比。
- 环境声：办事大厅的叫号“叮咚”声和轻微人声底噪。
- 交易解剖：这三个注册表的事件归入 `agents`。

## Capabilities
### New Capabilities
- `venue-agents`
### Modified Capabilities
- `city-map`、`tx-anatomy`

## Impact
- 新增 `src/venue/agents/`；修改注册、地图、文案、声音、anatomy、e2e。
- 网络：只在进场后读取，实时约 2 KB/分钟。
