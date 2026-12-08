## ADDED Requirements

### Requirement: 铸造数据
画廊 SHALL 用 `topics: [TRANSFER_TOPIC, ZERO_TOPIC]` 读取铸造日志，只保留带 4 个 topic 的 ERC-721 铸造，并 MUST 排除 ERC-8004 IdentityRegistry（`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`）和 V4 头寸管理合约（`0x6049c9a0e26405c0985f9e3685c87d0ae917f82b`）。查询过滤条件 MUST NOT 包含 `USDC_NATIVE_LOG`。实时轮询 15 秒；进场回填最近 20 分钟，≤120 KB、≤6 次请求，回填事件只更新状态、不演动作。

#### Scenario: ERC-20 铸造被忽略
- **WHEN** 查询结果里有一条带 3 个 topic 的 Transfer
- **THEN** 画廊不记录这条日志

### Requirement: 本地生成画作
每件藏品 SHALL 以“合约地址 + tokenId”为种子，在本地用 Canvas 确定性生成一幅抽象画；同一系列的配色和构图风格一致。画廊 MUST NOT 读取 tokenURI，MUST NOT 加载任何链上图片或元数据，MUST NOT 读取或显示系列的 name 和 symbol，系列只显示地址缩写。HUD SHALL 说明“画作由本页根据藏品编号生成，不是藏品本身的图片”。

#### Scenario: 同一藏品画面一致
- **WHEN** 同一个合约和 tokenId 在两次进场时出现
- **THEN** 两次生成的画面完全相同

### Requirement: 画廊场景
画廊 SHALL 显示 5 个展厅：前 4 个按本时段铸造数排序的系列各占一厅，第 5 厅为“其他”，每厅最多 8 幅，新作挂在最前，有射灯、长椅、一名策展人和若干参观者。每次实时铸造 SHALL 演策展人挂画（同一时刻只演一幅；队列超过 6 幅时只更新墙面）。只使用首包已有的 THREE 几何类。高档 ≤220 次绘制、≤20 万三角面，同时存在的画作纹理不超过 48 张。`__debug.venue('gallery')` SHALL 报告各展厅的幅数、队列长度和渲染统计。

#### Scenario: 新作挂墙
- **WHEN** 读到一次实时铸造
- **THEN** 策展人把该藏品的画挂到对应展厅的最前位置，射灯打亮它

### Requirement: 画廊 HUD 与报告
HUD SHALL 提供记分牌（铸造数、系列数、最活跃系列、时段剩余）、流水、“展厅”分页和详情卡（系列地址、tokenId、接收地址、交易链接）。时段报告 SHALL 给出铸造最多的系列、本时段铸造数和新出现的系列数。链上数据 MUST 用 textContent 或 Canvas 写入。

#### Scenario: 查看详情
- **WHEN** 点击一幅画
- **THEN** 详情卡显示该藏品的系列地址、tokenId、接收地址和交易链接
