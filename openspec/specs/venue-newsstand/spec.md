# venue-newsstand Specification

## Purpose
TBD - created by archiving change add-venue-newsstand. Update Purpose after archive.
## Requirements
### Requirement: 新闻来源
报刊亭 SHALL 通过统一的新闻来源接口读取新闻，本期接入方程式新闻 REST 接口（`https://api.eqn.news/public/v1`），由浏览器直接请求，不经过本站后端，不持久化任何数据。全部频道 SHALL 可选，不隐藏任何频道。只在进入报刊亭时请求，在场时每 30 秒刷新一次最新页，离场即停止；地图读数每 120 秒请求 1 条。收到 429 时 SHALL 按 `Retry-After` 暂停；接口不可用时显示“新闻暂时不可用，稍后重试”，城市其他部分不受影响。

#### Scenario: 离场停止
- **WHEN** 用户离开报刊亭
- **THEN** 不再发出 `/news` 列表请求，只保留地图读数的低频请求

#### Scenario: 被限流
- **WHEN** 接口返回 429 且 `Retry-After: 10`
- **THEN** 10 秒内不再请求，之后恢复

### Requirement: 精确搜索
报刊亭 SHALL 先调用接口搜索，再在本地精确匹配：含拉丁字母的词按单词边界、不区分大小写匹配；中文词按包含匹配；与 `coins` 完全相等的代号也算命中；多个词须全部命中。精确命中不足 10 条且有下一页时 SHALL 继续取下一页，最多 3 页。界面 SHALL 显示“接口返回 n 条，精确匹配 m 条”，并提供“显示全部接口结果”开关。精确匹配为 0 时显示“最近 30 天没有相关新闻”。

#### Scenario: 误命中被过滤
- **WHEN** 搜索 “Arc”，接口返回的 50 条里没有一条含完整单词 Arc
- **THEN** 列表为空，显示“接口返回 50 条，精确匹配 0 条”和“最近 30 天没有相关新闻”

#### Scenario: 真命中保留
- **WHEN** 搜索 “USDC”
- **THEN** 只显示标题、正文或币种里含完整单词 USDC 的新闻

### Requirement: 报刊亭场景
报刊亭 SHALL 显示夜间街角报亭：亭顶 LED 标题条滚动最新 5 条标题，报刊架上是程序生成、不含真实刊物名的封面，有一名摊主和 2–4 名路人。在场时读到新新闻 SHALL 让摊主把一张号外挂到架子最前面（每 10 秒最多 1 次，架上最多 6 张）。只使用首包已有的 THREE 几何类；高档 ≤220 次绘制、≤20 万三角面。`__debug.venue('newsstand')` SHALL 报告条目数、号外数、请求状态、匹配统计和渲染统计。开启声音时，报刊亭 SHALL 播放低声起伏的远处车流，间或响起脚步和风吹纸页的沙沙声。

#### Scenario: 新新闻到达
- **WHEN** 在场时刷新读到一条新新闻
- **THEN** 列表顶部出现该条并高亮，LED 标题条更新，摊主挂上一张号外

### Requirement: 新闻 HUD
HUD SHALL 提供来源分页（“实时新闻”“官方入口”）、快捷搜索词（Circle、USDC、Arc）、搜索框、频道筛选、币种筛选、新闻列表（时间、频道、来源、按界面语言显示的标题）、加载更多和详情（正文、标“AI 生成，仅供参考”的摘要、币种、来源、原文链接）。原文链接 MUST 只接受 `https:`，在新标签以 `rel="noopener noreferrer"` 打开。第三方内容 MUST 用 textContent 写入。底部 SHALL 常驻免责声明：“来源：方程式新闻。内容由第三方自动抓取和翻译，可能有误，不构成投资建议。”

#### Scenario: 切换语言
- **WHEN** 界面切到英文
- **THEN** 列表标题显示该条的英文内容，英文为空时显示中文

### Requirement: 官方入口
报刊亭 SHALL 提供“官方入口”页，以纯文字卡片列出 Circle 新闻室、Circle 博客、Arc 博客、Circle 开发者文档、Arc 文档五个官方页面，标明“外部链接 · 官方网站”，点击在新标签以 `rel="noopener noreferrer"` 打开。该页 MUST NOT 请求或抓取官方网站内容，MUST NOT 使用任何 logo 或仿照官方页面的样式。

#### Scenario: 打开官方新闻室
- **WHEN** 用户点击“Circle 新闻室”卡片
- **THEN** 新标签打开 `https://www.circle.com/pressroom`，报刊亭不发出任何对该站的请求

### Requirement: 报刊亭室内细节第二轮
报刊亭室内 SHALL 以邮局为精细度标杆补齐陈设：雨棚、灯箱招牌与包边、杂志架与成摞报纸、明信片转架、收银台与台灯、街角路灯、邮筒、长椅、地面砖纹、背后街景夜色、号外挂绳与夹子。陈设 MUST 是程序化几何体或 Canvas 纹理，MUST NOT 出现真实品牌或真实报刊名。背景陈设和背景角色 MUST NOT 可点击、MUST NOT 进入流水或统计。

#### Scenario: 默认机位可读
- **WHEN** 桌面 1440×900 高档进入报刊亭，面板展开
- **THEN** 新增陈设在默认机位可见，主体与标牌可读，不被面板遮挡，人物不穿模

#### Scenario: 背景陈设不可点击
- **WHEN** 用户点击新增的背景陈设
- **THEN** 不打开详情卡，流水和记分牌没有变化

