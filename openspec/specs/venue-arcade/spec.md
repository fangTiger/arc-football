# venue-arcade Specification

## Purpose
TBD - created by archiving change add-venue-arcade. Update Purpose after archive.
## Requirements
### Requirement: 街机列表
游戏厅 SHALL 从配置文件读取项目列表，每一项包含 id、分组（`game` 小游戏 / `fortune` 占卜）、名称（中英）、类型、一句话介绍、钱包或付费说明、作者、可选的操作说明，以及 HTTPS 外链、有效的 `embed` 路径或 `inline` 动态导入函数。`embed` 路径 SHALL 匹配 `^games/[a-z0-9-]+/[a-z0-9._-]+$`，文件名 SHALL 为有效文件段。配置了 `embed` 或 `inline` 的项目可以省略 `url`。`game` 项 SHALL 对应室内一台街机，`fortune` 项 SHALL 放在游戏厅一角单独的占卜亭里（木质小亭、红灯笼、“易”字招牌），不占街机位。HUD 列表 SHALL 按“小游戏”“占卜”分两组。无有效入口的项 MUST NOT 显示。

#### Scenario: 第一批
- **WHEN** 用户进入游戏厅
- **THEN** 街机排里依次有 Mars Roadster、“合成大牛马”、“分拣邮差”“链上节拍”和两台“即将上架”的街机，Yarrow 在占卜亭里，列表分“小游戏”和“占卜”两组

#### Scenario: 游戏和占卜计数
- **WHEN** 用户查看游戏厅地图提示或室内记分牌
- **THEN** 显示“4 台街机 · 1 个占卜亭在营业”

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

#### Scenario: 分拣邮差街机动画
- **WHEN** 用户观察《分拣邮差》的街机屏幕并切换语言
- **THEN** 信件从左滑向右方，经过盖章机时邮戳落下，屏幕文字跟随当前语言

#### Scenario: 链上节拍街机动画
- **WHEN** 用户观察《链上节拍》的街机屏幕
- **THEN** 五条发光轨道随节拍下落音符，中央空格轨更宽，屏幕底栏显示“▶ PLAY”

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
游戏厅里每台可玩的街机 SHALL 在屏幕位置直接显示一个发光的“▶ PLAY”按钮（DOM 按钮，跟随 3D 投影，被遮挡或离开画面时隐藏）。点击按钮 SHALL 直接启动：`embed` 和 `inline` 项打开全屏弹层，外链项在新标签页打开，不需要经过介绍卡。占卜亭的按钮 SHALL 写“▶ 起卦 · 0.05 USDC”（英文 "▶ Reading · 0.05 USDC"），把付费金额写在按钮上。点击街机的其他位置时，仍然打开介绍卡。“即将上架”的街机不显示按钮。

#### Scenario: 一键开玩
- **WHEN** 用户进入游戏厅，直接点“合成大牛马”屏幕上的“▶ PLAY”
- **THEN** 全屏弹层打开游戏，介绍卡不出现

#### Scenario: 付费项写明金额
- **WHEN** 用户查看占卜亭
- **THEN** 按钮写“▶ 起卦 · 0.05 USDC”，点击后在新标签页打开

#### Scenario: 直达分拣邮差
- **WHEN** 用户点《分拣邮差》街机屏幕上的“▶ PLAY”
- **THEN** 宿主按需加载游戏模块并打开弹层

### Requirement: 页面内小游戏
游戏厅 SHALL 支持带 `inline` 字段的街机项：介绍卡按钮写“开始玩 →”，点击后在全屏弹层里运行游戏，不打开新标签页。弹层打开期间，城市和场所渲染 SHALL 暂停。用户按 Esc 或点“← 回到游戏厅”时，系统 SHALL 退出游戏、释放游戏的计时器、请求、几何体、纹理和音频节点，并恢复游戏厅。游戏的网络请求 SHALL 经过城市的网络令牌桶。最高分只保存在本次页面会话的内存里。游戏打开期间游戏厅环境声 SHALL 收起，退出后恢复。游戏内容区 SHALL 是定位容器，游戏可以用绝对定位铺满内容区而不盖住顶栏。游戏可以提供关闭后的资源快照，退出后 `__debug.minigame()` 在 `open: false` 之外附带该快照。

#### Scenario: 开始与退出
- **WHEN** 用户在游戏厅点一台 inline 街机的“开始玩 →”，玩 10 秒后按 Esc
- **THEN** 弹层关闭，游戏厅恢复渲染，`__debug.minigame().open` 为 `false`，没有残留的计时器和请求

#### Scenario: 小游戏加载失败
- **WHEN** 用户启动页面内小游戏，动态导入或挂载失败
- **THEN** 弹层关闭，游戏厅恢复渲染，HUD 显示当前语言的非阻塞提示并自动清除

#### Scenario: 关闭后的资源快照
- **WHEN** 用户玩《链上节拍》后点“退出”
- **THEN** `__debug.minigame()` 返回 `open: false`，音频状态为 `closed`，活动音频节点为 0

### Requirement: 游戏厅陈设与灯光
游戏厅 SHALL 包含不可点击的布景：兑币机、奖品柜台、抓娃娃机、桌上曲棍球台、圆凳、后墙霓虹灯字与霓虹图形、细霓虹灯条天花和街机前的彩色地面光斑；不出现真实品牌或真实游戏名。“即将上架”的街机 SHALL 显示低亮度待机画面。布景 MUST NOT 遮挡街机屏幕：近景对焦任一街机或占卜亭时，从镜头到屏幕中心的连线不与任何布景相交。布景 MUST NOT 加入可点击目标。高档 ≤220 次绘制、≤20 万三角面。

#### Scenario: 近景不被遮挡
- **WHEN** 依次近景对焦每台街机和占卜亭
- **THEN** 镜头到屏幕中心的射线首先命中该屏幕

#### Scenario: 待机画面
- **WHEN** 打开游戏厅
- **THEN** 两台“即将上架”街机显示扫描线和 INSERT COIN 待机画面，而不是空白屏

