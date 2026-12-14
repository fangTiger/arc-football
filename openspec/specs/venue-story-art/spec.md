# venue-story-art Specification

## Purpose
TBD - created by archiving change venue-story-art. Update Purpose after archive.
## Requirements
### Requirement: 桌面入口与插画一对一对应

桌面网页 SHALL 在中央体育场、夜市、游戏厅、开发者工坊和流动性码头的地图介绍卡分别显示 Match Day、Night Market、Arcade、Builders 和 Harbour。关于页顶部 SHALL 显示 Night City。新手引导欢迎卡 SHALL 以 Arc Express 为题显示 Hong Kong，并保留已有指引。漫游出发界面 SHALL 显示 After Dark，开始驾驶或切换站点时收起。无匹配的场所 SHALL 保持原卡片布局。插画只用于界面，不进入场所的 3D 内景。

#### Scenario: 有题图的场所

- **WHEN** 在桌面城市地图点选中央体育场
- **THEN** 介绍卡最上方显示 Match Day，场所标题和文案位于图下

#### Scenario: 无题图的场所

- **WHEN** 在地图点选造币厂
- **THEN** 介绍卡正常显示，顶部没有题图及预留空间

### Requirement: 题图版式和动态效果

场所题图 SHALL 贴齐 340 px 介绍卡的顶部和左右边缘，沿用顶部圆角，预留约 150 px 高度。图像 SHALL 使用 cover 和每张图独立配置的裁切焦点，底部渐变融入卡片的深色表面，左下显示低调的英文编号和图名。题图 SHALL 从焦点横向缓慢移动约十秒，播放一次后停住，并遵守减少动态效果的系统设置。

#### Scenario: 减少动态效果

- **WHEN** 用户启用了减少动态效果并打开介绍卡
- **THEN** 题图保持焦点构图，尺寸和文案位置不随图像加载改变

### Requirement: 大图遮罩和键盘交互

题图 SHALL 使用带中英可访问名称的按钮。激活时 SHALL 打开全屏遮罩，显示大图及「编号 · 英文名 · Arc City Stories」标题。Esc、点击图外遮罩或关闭按钮 SHALL 关闭大图并恢复触发按钮焦点；Esc 只作用于最上层的大图。界面不提供下载或分享操作。

#### Scenario: 从介绍卡关闭大图

- **WHEN** 用户用键盘打开体育场大图后按 Esc
- **THEN** 大图关闭，焦点回到题图，体育场介绍卡保持打开

### Requirement: 两档素材按需加载

每张图 SHALL 提供 720×240、最多 60,000 字节的卡片 WebP 和 1800×600、最多 250,000 字节的大图 WebP。地图首屏 MUST NOT 请求任何题图资源。卡片打开后使用延迟加载、异步解码的缩略图；首次自动出现的欢迎卡在用户与卡片交互时才请求图像。大图资源仅在其遮罩打开后请求。加载前保留深色背景和固定图像布局。

#### Scenario: 首次访问并查看插画

- **WHEN** 地图首屏准备就绪且用户尚未操作
- **THEN** 没有 `/stories/` 请求
- **WHEN** 用户打开有题图的介绍卡并激活题图按钮
- **THEN** 先请求 720 宽图，打开遮罩后才请求 1800 宽图

