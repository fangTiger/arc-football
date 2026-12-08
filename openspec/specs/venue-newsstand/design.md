# Design: 报刊亭（当前设计）

## 新闻来源
```
NewsSource = {
  id, label: { zh, en }, attribution: { zh, en }, home,   // home 为来源主页
  channels(): Promise<[{ key, zh, en }]>,
  list({ channel, coin, query, before, limit }): Promise<{ items: NewsItem[], next }>,
}
NewsItem = { id, time, channels: string[], source, text: { zh, en }, coins: string[], url, sourceUrl, ai: { summary?: { zh, en }[] } | null }
```
- 方程式新闻实现（`sources/eqn.js`）：
  - `GET /news`、`GET /channels`；`limit` 用 20，搜索时用 50；
  - 字段映射：`no` 对应 id，`zh`/`en` 对应 text，`ai.summary.points` 对应摘要；
  - 429 时读 `Retry-After`，按它暂停；其他错误显示“新闻暂时不可用，稍后重试”，不影响城市其他部分；
  - 链接只接受 `https:` 开头的 URL，否则不显示链接。
- 后续接 Circle 官方新闻时，只需新增一个 NewsSource 并在来源分页里注册，场景与 HUD 不改。

## 精确匹配
- `query` 按空格分词，每个词都要命中：
  - 含拉丁字母的词：在 `text.en` 和 `text.zh` 上做单词边界匹配，不区分大小写，前后不能紧挨拉丁字母或数字；
  - 中文词：在 `text.zh` 上做包含匹配；
  - 大写、长度 2–10 的纯字母词，若与某条的 `coins` 完全相等也算命中。
- 搜索流程：
  1. 接口搜索第 1 页；
  2. 若精确命中不足 10 条且有下一页，再取下一页，最多 3 页；
  3. 列表默认显示精确命中，旁边写“接口返回 n 条，精确匹配 m 条”，并有开关“显示全部接口结果”。
- 输入停止 500ms 或按回车才搜索；连续搜索时取消上一次。

## 刷新
- 在场且未搜索时，每 30 秒请求最新一页，`fetch` 用默认缓存模式，让浏览器带 ETag 复用。
- 新条目插在列表顶部，并短暂高亮；同时触发场景里“挂号外”的动作，每 10 秒最多 1 次。
- 离场即停止请求。地图读数用 mapSample，每 120 秒 `limit=1`。

## 场景（对齐 8 层精细度标尺）
- 机位：人行道斜看报亭正面，背景是市政区街景、路灯、湿润路面反光。
- 报亭：
  - 金属亭身、遮雨檐、亭顶 LED 标题条，用 CanvasTexture 从右往左滚动最新 5 条标题；
  - 左右报刊架挂满杂志和报纸，封面是程序生成的色块和通用字样，不出现真实刊物名；
  - 柜台、收银盘、小电视。
- 人物：摊主一名，在柜台后整理或挂报纸；路人 2–4 名，走过或驻足看报（使用 ambient actor）。
- 号外：有新新闻时，摊主把一张带标题的新报纸挂到架子最前面；架上最多 6 张号外，超过时最旧的收走。
- 只用首包已有的 THREE 几何类。高档 ≤220 次绘制、≤20 万三角面。
- `__debug.venue('newsstand')` 报告条目数、号外数、最近一次请求状态、精确匹配统计和渲染统计。

## HUD
- 来源分页：“实时新闻”“官方入口”。
- 官方入口：5 张文字卡片（名称、一句话说明、域名），链接写死在代码里：
  - `https://www.circle.com/pressroom`
  - `https://www.circle.com/blog`
  - `https://www.arc.io/blog`
  - `https://developers.circle.com`
  - `https://docs.arc.io`
  卡片标“外部链接 · 官方网站”，新标签打开，不发任何请求，不用 logo。
- 实时新闻搜索框下有快捷词 Circle、USDC、Arc，点击即按该词精确搜索。
- 工具条：搜索框、频道下拉（全部频道，来自 `/channels`）、币种输入、“显示全部接口结果”开关。
- 列表：时间（本地时区）、频道、来源、标题（按界面语言取 zh 或 en，缺失时用另一种）；点击打开详情；底部“加载更多”。
- 详情：正文全文、AI 摘要（标“AI 生成，仅供参考”）、相关币种、来源、原文链接（新标签，`rel="noopener noreferrer"`）。
- 所有第三方内容 MUST 用 textContent 写入。
- 免责声明常驻底部。
