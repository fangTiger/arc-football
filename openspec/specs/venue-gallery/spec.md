# venue-gallery Specification

## Purpose
TBD - created by archiving change add-venue-gallery. Update Purpose after archive.
## Requirements
### Requirement: 铸造数据
画廊 SHALL 用 `topics: [TRANSFER_TOPIC, ZERO_TOPIC]` 读取铸造日志，只保留带 4 个 topic 的 ERC-721 铸造，并 MUST 排除 ERC-8004 IdentityRegistry（`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`）和 V4 头寸管理合约（`0x6049c9a0e26405c0985f9e3685c87d0ae917f82b`）。查询过滤条件 MUST NOT 包含 `USDC_NATIVE_LOG`。实时轮询 15 秒。进场回填分两段：
1. 用上述 topics 查询最近 20 分钟，最多 120 KB 和 6 次请求。
2. 从第一段和实时查询已识别的 ERC-721 系列中选最多 20 个去重地址，用 `{ address: [...], topics: [TRANSFER_TOPIC, ZERO_TOPIC] }` 从第一段已覆盖范围之前向前补读，目标窗口为 2 小时。每页仍遵守现有的 500 块上限，最多 80 KB 和 4 次请求，达到任一上限即停止。没有已知地址时跳过本段。

两段回填只更新状态，不演动作。第二段只覆盖指定系列，统计覆盖范围仍以第一段和实时报送为准。两段分别记录匹配条数、请求数和字节数。

#### Scenario: ERC-20 铸造被忽略
- **WHEN** 查询结果里有一条带 3 个 topic 的 Transfer
- **THEN** 画廊不记录这条日志

#### Scenario: 定向补读旧藏品
- **WHEN** 第一段或实时查询已识别符合条件的 ERC-721 系列
- **THEN** 第二段只查询这些系列，旧藏品直接进入展墙状态

### Requirement: 本地生成画作
每件藏品 SHALL 以“合约地址 + tokenId”为种子，在本地用 Canvas 确定性生成一幅抽象画；系列地址决定配色和构图族，至少提供八种构图。tokenId 决定元素数量、位置、旋转、尺度、主次色比例和细节。铸造数相同时优先给尚未展示的构图分配展厅，同一作品的像素保持稳定。画廊 MUST NOT 读取 tokenURI，MUST NOT 加载任何链上图片或元数据，MUST NOT 读取或显示系列的 name 和 symbol，系列只显示地址缩写。HUD SHALL 说明“画作由本页根据藏品编号生成，不是藏品本身的图片”。

#### Scenario: 同一藏品画面一致
- **WHEN** 同一个合约和 tokenId 在两次进场时出现
- **THEN** 两次生成的画面完全相同

### Requirement: 画廊场景
画廊 SHALL 显示 5 个展厅。前 4 个展厅按以下顺序分配：先给作品数（本时段与已读旧作合计）不少于 3 件的系列，按本时段铸造数排序各占一厅，该时段不足 4 个系列时可用已读取的旧系列；仍有空厅时，由已开厅的系列按排名依次开“续展”厅，挂该系列接下来的 8 幅作品，续展厅 MUST NOT 混挂其他系列，名牌和 HUD 标出“续展”；仍有空厅时才用不足 3 件的系列填厅。第 5 厅为“更多藏品”：先挂未单独开厅的系列，仍有空位时续挂前四厅放不下的作品。每厅最多 8 幅，新作挂在该系列第一个展厅的最前，空位显示暗淡的空画框，有射灯、长椅、一名策展人和若干参观者。每次实时铸造 SHALL 演策展人挂画（同一时刻只演一幅；队列超过 6 幅时只更新墙面）。只使用首包已有的 THREE 几何类。高档 ≤220 次绘制、≤20 万三角面，同时存在的画作纹理不超过 48 张。`__debug.venue('gallery')` SHALL 报告各展厅的幅数、队列长度和渲染统计。

#### Scenario: 新作挂墙
- **WHEN** 读到一次实时铸造
- **THEN** 策展人把该藏品的画挂到该系列第一个展厅的最前位置，射灯打亮它

#### Scenario: 铸造集中在两个系列
- **WHEN** 系列 A 有 30 件、系列 B 有 12 件、系列 C 和 D 各 1 件
- **THEN** 第 1–4 厅依次为 A、B、A 续展、B 续展，第 5 厅先挂 C、D，再续挂 A 放不下的作品

#### Scenario: 只有小系列
- **WHEN** 所有系列都不足 3 件
- **THEN** 按铸造数排序各占一厅，与原规则一致

### Requirement: 画廊 HUD 与报告
HUD SHALL 提供记分牌（铸造数、系列数、最活跃系列、时段剩余）、流水、“展厅”分页和详情卡（系列地址、tokenId、接收地址、交易链接）。时段报告 SHALL 给出铸造最多的系列、本时段铸造数和新出现的系列数。链上数据 MUST 用 textContent 或 Canvas 写入。

#### Scenario: 查看详情
- **WHEN** 点击一幅画
- **THEN** 详情卡显示该藏品的系列地址、tokenId、接收地址和交易链接

