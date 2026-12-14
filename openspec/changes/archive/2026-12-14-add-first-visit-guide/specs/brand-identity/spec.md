## ADDED Requirements

### Requirement: 城市链接预览

城市入口 SHALL 提供标题为“Night City · built on Arc”的 Open Graph 和 Twitter 大图预览，描述城市对 Arc 链上 USDC 活动的实时呈现。预览图 SHALL 是 1200×630 的城市总览夜景 JPEG，以 82–88 的 JPEG 质量保存，目标体积不超过 250 kB。图片不叠加 Arc 或 Circle 标志。

#### Scenario: 抓取城市链接的元数据

- **WHEN** 社交平台读取构建后的主页 HTML
- **THEN** Open Graph 提供标题、描述、website 类型、图片绝对地址、宽高和替代文本
- **AND** Twitter 提供 summary_large_image 类型以及同一标题、描述与图片
- **AND** 游戏厅独立游戏页不包含这些城市入口的标签

#### Scenario: 切换站点域名

- **WHEN** 使用 `VITE_SITE_URL` 构建
- **THEN** 两组标签使用所配置站点上的 `/og-image.jpg`，默认站点为 `https://arc-football.vercel.app`
- **AND** 图片随构建复制，正常浏览首页时不请求它
