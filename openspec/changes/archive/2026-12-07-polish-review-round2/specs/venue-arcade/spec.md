## MODIFIED Requirements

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
