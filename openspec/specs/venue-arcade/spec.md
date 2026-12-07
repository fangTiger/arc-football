# venue-arcade Specification

## Purpose
TBD - created by archiving change add-venue-arcade. Update Purpose after archive.
## Requirements
### Requirement: 街机列表
游戏厅 SHALL 从配置文件读取项目列表，每一项包含 id、分组（`game` 小游戏 / `fortune` 占卜）、名称（中英）、类型、一句话介绍、钱包或付费说明、作者，以及 HTTPS 外链或有效的 `embed` 路径。`embed` 路径 SHALL 匹配 `^games/[a-z0-9-]+/[a-z0-9._-]+$`，文件名 SHALL 为有效文件段。配置了 `embed` 的项目可以省略 `url`。`game` 项 SHALL 对应室内一台街机，`fortune` 项 SHALL 放在游戏厅一角单独的占卜亭里（木质小亭、红灯笼、“易”字招牌），不占街机位。HUD 列表 SHALL 按“小游戏”“占卜”分两组。无有效入口的项 MUST NOT 显示。

#### Scenario: 第一批
- **WHEN** 用户进入游戏厅
- **THEN** 街机排里依次有 Mars Roadster、“合成大牛马”和“即将上架”的街机，Yarrow 在占卜亭里，列表分“小游戏”和“占卜”两组

#### Scenario: 游戏和占卜计数
- **WHEN** 用户查看游戏厅地图提示或室内记分牌
- **THEN** 显示“2 台街机 · 1 个占卜亭在营业”

### Requirement: 介绍卡与跳转
点击一台街机、占卜亭或列表中的一行（行尾写“看介绍 →”）时，系统 SHALL 推近镜头并显示介绍卡，内容包括名称、类型、一句话介绍、钱包或付费说明和作者。外链项目 SHALL 显示“外部网站，将在新标签页打开”，其按钮 SHALL 在新标签页打开链接（noopener、noreferrer），保留当前页面。内嵌项目 SHALL 显示“开始玩 →”并在用户点击后才加载游戏。系统 MUST NOT 嵌入外部页面，也 MUST NOT 在用户点击前向外部街机或占卜网站发出请求。

#### Scenario: 打开 Yarrow
- **WHEN** 用户点 Yarrow 占卜亭，再点“去起卦 →”
- **THEN** 新标签页打开 https://yarrow-six.vercel.app/，介绍卡上写有“每次 0.05 USDC（Arc 主网）”

#### Scenario: 重新进入
- **WHEN** 用户打开某台街机的介绍卡后返回城市，再次进入游戏厅
- **THEN** 镜头回到整排街机的默认机位，介绍卡关闭

### Requirement: 街机屏幕
每台街机的屏幕 SHALL 用 Canvas 程序绘制动画（标题、一句话、像素画面），MUST NOT 加载外部图片。场景挂起时动画 SHALL 暂停。

#### Scenario: 合成大牛马街机动画
- **WHEN** 用户观察“合成大牛马”街机屏幕
- **THEN** 屏幕循环播放两位穿衬衫、戴工牌的像素上班族相撞，合成时闪光并显示“升职！ / PROMOTED!”，职级牌由“实习生 / Intern”切换到“试用期 / New Hire”

#### Scenario: 不加载外部资源
- **WHEN** 用户在游戏厅停留 30 秒
- **THEN** 页面没有发出任何指向游戏地址所在域名的请求

### Requirement: 游戏厅场景与调试
游戏厅 SHALL 是霓虹游戏厅室内，包括一排街机和持续活动的背景人物（玩家、围观者）。高档 ≤200 draw call、≤20 万三角面。游戏厅不读链上数据，没有记分牌和周期报告。系统 SHALL 提供 `window.__debug.venue('arcade')`，返回街机数量、当前聚焦的街机和渲染统计。

#### Scenario: 预算
- **WHEN** 1440×900 高档停在游戏厅默认机位
- **THEN** `__debug.place().render.calls` ≤ 200，`triangles` ≤ 200000

### Requirement: 街机内嵌游戏
游戏厅 SHALL 支持带 `embed` 字段（同源相对路径）的街机项。介绍卡按钮写“开始玩 →”，点击后打开全屏弹层，用同源 iframe 加载该游戏，并把当前语言作为 `?lang=` 传入。iframe SHALL 允许全屏并在加载后获得焦点。弹层打开期间，城市和场所的渲染 SHALL 暂停。弹层顶栏 SHALL 持续显示游戏名和“← 回到游戏厅”，父页有焦点时 SHALL 支持 Esc 关闭弹层。关闭时 SHALL 将 iframe 指向 `about:blank` 后移除，并恢复游戏厅，场所的统计和回填 MUST NOT 被重置。内嵌游戏 MUST NOT 引入外部请求。

#### Scenario: 开始玩合成大牛马
- **WHEN** 用户在游戏厅点“合成大牛马”街机，再点“开始玩 →”
- **THEN** 全屏弹层加载 `games/niuma/index.html?lang=zh`，城市渲染暂停

#### Scenario: 回到游戏厅
- **WHEN** 用户点“← 回到游戏厅”
- **THEN** 弹层关闭，iframe 被移除，游戏厅恢复渲染，镜头回到街机排

### Requirement: 街机上的直达按钮
游戏厅里每台可玩的街机和占卜亭，SHALL 在自己的屏幕画面底部显示像素风的“▶ PLAY”闪烁字样（画在屏幕的 Canvas 纹理里，不使用浮动的 DOM 按钮）。屏幕本身是点击区域：悬停时屏幕变亮、指针变为手形；点击屏幕 SHALL 直接启动——`embed` 项打开全屏弹层，外链项在新标签页打开——不经过介绍卡。在总览、切换街机和特写等任何机位，都 SHALL 可以点击屏幕开玩。点击机身的其他位置时，打开介绍卡。占卜亭放在街机排的最右侧，它的屏幕同样写“▶ PLAY”；付费金额只写在介绍卡和列表里。“即将上架”的街机不显示 PLAY，屏幕也不可点击。

#### Scenario: 一键开玩
- **WHEN** 用户进入游戏厅，点“合成大牛马”的屏幕
- **THEN** 全屏弹层打开游戏，介绍卡不出现

#### Scenario: 切换后仍可开玩
- **WHEN** 用户先点 Mars Roadster 的机身看介绍，再点合成大牛马的屏幕
- **THEN** 直接打开合成大牛马

#### Scenario: 占卜亭在最后
- **WHEN** 用户查看游戏厅总览
- **THEN** 占卜亭在街机排的最右侧，屏幕写“▶ PLAY”

