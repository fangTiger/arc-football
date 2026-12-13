## MODIFIED Requirements
### Requirement: 街机列表
游戏厅 SHALL 从配置文件读取项目列表，每一项包含 id、分组（`game` 小游戏 / `fortune` 占卜）、名称（中英）、类型、一句话介绍、钱包或付费说明、作者、可选的操作说明，以及 HTTPS 外链、有效的 `embed` 路径或 `inline` 动态导入函数。`embed` 路径 SHALL 匹配 `^games/[a-z0-9-]+/[a-z0-9._-]+$`，文件名 SHALL 为有效文件段。配置了 `embed` 或 `inline` 的项目可以省略 `url`。`game` 项 SHALL 对应室内一台街机，`fortune` 项 SHALL 放在游戏厅一角单独的占卜亭里（木质小亭、红灯笼、“易”字招牌），不占街机位。HUD 列表 SHALL 按“小游戏”“占卜”分两组。无有效入口的项 MUST NOT 显示。街机 SHALL 按可玩性排序：Mars Roadster、合成大牛马、守桥人、飞刀夜巷、链上节拍、分拣邮差。

#### Scenario: 街机顺序
- **WHEN** 用户进入游戏厅
- **THEN** 街机排里依次有 Mars Roadster、“合成大牛马”、“守桥人”、“飞刀夜巷”、“链上节拍”、“分拣邮差”和一台“即将上架”的街机，Yarrow 在占卜亭里，列表分“小游戏”和“占卜”两组

#### Scenario: 游戏和占卜计数
- **WHEN** 用户查看游戏厅地图提示或室内记分牌
- **THEN** 显示可玩街机数与占卜亭数，例如“6 台街机 · 1 个占卜亭在营业”
