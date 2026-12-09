# venue-cinema Specification

## Purpose
TBD - created by archiving change add-venue-cinema. Update Purpose after archive.
## Requirements
### Requirement: 视频清单
系统 SHALL 用一份元数据清单按“栏目 → 季 → 集”组织视频。每集 SHALL 有短名、中英标题、时长、对应场所 id 和状态（即将上映 / 已上映）。视频、字幕、封面地址 SHALL 由媒体根地址加短名和固定后缀拼接，根地址来自构建环境变量；媒体文件 MUST NOT 进入代码仓库。新增栏目或集 MUST 只需改清单数据。

#### Scenario: 未配置媒体地址
- **WHEN** 构建时没有设置媒体根地址
- **THEN** 所有集按即将上映展示，不发出任何媒体请求

### Requirement: 放映厅节目单
放映厅 SHALL 提供节目单：栏目页签由清单生成；当前栏目按季分组展示 16:9 海报卡片（集号、中英标题、时长、对应场所、状态角标）；提供按场所筛选，集数多于 12 时提供标题搜索；提供“从第 1 集看起”；“已看过”标记 MUST 只保存在浏览器本地。没有封面时 SHALL 用夜校黑板样式生成占位海报。

#### Scenario: 筛选
- **WHEN** 用户在 Arc 夜校栏目点选“造币厂”
- **THEN** 只显示对应造币厂的那一集

#### Scenario: 即将上映
- **WHEN** 用户点击即将上映的集
- **THEN** 不打开播放器、不发媒体请求，卡片提示即将上映

### Requirement: 播放层
点击已上映的集 SHALL 打开播放层：视频在用户点击播放前 MUST NOT 加载（只显示海报）；中英字幕按界面语言默认选中并可切换；提供上一集、下一集和对应场所按钮；Esc 关闭；打开时暂停场所渲染，关闭后恢复。`?place=cinema&ep=<短名>` SHALL 直接打开该集。

#### Scenario: 点击才加载
- **WHEN** 播放层打开但用户尚未点击播放
- **THEN** 没有对视频文件的网络请求

### Requirement: 放映厅场景
放映厅室内 SHALL 是夜校放映教室：黑板墙、投影幕布显示当前集海报、座椅、U 老师与小 402 立牌（原创形象，不出现任何品牌标志）。背景陈设 MUST NOT 可点击；离场释放资源。

#### Scenario: 默认机位
- **WHEN** 桌面 1440×900 高档进入放映厅
- **THEN** 幕布、立牌和节目单同时可见，节目单不遮挡幕布主体

