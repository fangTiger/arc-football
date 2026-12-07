# venue-arcade Specification

## Purpose
TBD - created by archiving change add-venue-arcade. Update Purpose after archive.
## Requirements
### Requirement: 街机列表
游戏厅 SHALL 从配置文件读取项目列表，每一项包含 id、分组（`game` 小游戏 / `fortune` 占卜）、名称（中英）、类型、一句话介绍、钱包或付费说明、作者和 https 地址。`game` 项 SHALL 对应室内一台街机；`fortune` 项 SHALL 放在游戏厅一角单独的占卜亭里（木质小亭、红灯笼、“易”字招牌），不占街机位。HUD 列表 SHALL 按“小游戏”“占卜”分两组。url 不是 https 的项 MUST NOT 显示。

#### Scenario: 第一批
- **WHEN** 用户进入游戏厅
- **THEN** 街机排里有 Mars Roadster 和“即将上架”的街机，Yarrow 在占卜亭里；列表分“小游戏”和“占卜”两组

### Requirement: 介绍卡与跳转
点击一台街机、占卜亭或列表中的一行（行尾写“看介绍 →”）时，系统 SHALL 推近镜头并显示介绍卡，内容包括：名称、类型、一句话介绍、钱包或付费说明、作者、“外部网站，将在新标签页打开”和“去玩 →”按钮。点击“去玩 →”SHALL 在新标签页打开该地址（noopener、noreferrer），当前页面不跳走。系统 MUST NOT 嵌入外部页面，也 MUST NOT 向外部站点发出任何请求，直到用户点击。

#### Scenario: 打开 Yarrow
- **WHEN** 用户点 Yarrow 占卜亭，再点“去玩 →”
- **THEN** 新标签页打开 https://yarrow-six.vercel.app/，介绍卡上写有“每次 0.05 USDC（Arc 主网）”

#### Scenario: 重新进入
- **WHEN** 用户打开某台街机的介绍卡后返回城市，再次进入游戏厅
- **THEN** 镜头回到整排街机的默认机位，介绍卡关闭

### Requirement: 街机屏幕
每台街机的屏幕 SHALL 用 Canvas 程序绘制动画（标题、一句话、像素画面），MUST NOT 加载外部图片。场景挂起时动画 SHALL 暂停。

#### Scenario: 不加载外部资源
- **WHEN** 用户在游戏厅停留 30 秒
- **THEN** 页面没有发出任何指向游戏地址所在域名的请求

### Requirement: 游戏厅场景与调试
游戏厅 SHALL 是霓虹游戏厅室内，包括一排街机和持续活动的背景人物（玩家、围观者）。高档 ≤200 draw call、≤20 万三角面。游戏厅不读链上数据，没有记分牌和周期报告。系统 SHALL 提供 `window.__debug.venue('arcade')`，返回街机数量、当前聚焦的街机和渲染统计。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在游戏厅默认机位
- **THEN** `__debug.place().render.calls` ≤ 200，`triangles` ≤ 200000

