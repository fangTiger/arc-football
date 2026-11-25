## MODIFIED Requirements

### Requirement: USDC × 合作方标识位
系统 SHALL 在品牌区显示 USDC 标识位与合作方标识位。标识图片路径来自 `site.json` 的 `usdcLogo` 和 `partnerLogo`（默认为空），项目本身不附带任何第三方商标文件；未设置或加载失败时，USDC 位显示内置通用硬币，合作方位隐藏并显示「Live USDC on Arc」。页面 MUST NOT 为探测可选文件发出会返回 404 的请求。

#### Scenario: 未设置标识
- **WHEN** `site.json` 中 `partnerLogo` 为空
- **THEN** 品牌区只显示内置硬币与「Live USDC on Arc」，控制台无 404
