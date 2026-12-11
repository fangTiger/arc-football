# 品牌标识设计

## LOGO“城心光轮”（Hub）
64×64 视框：深夜蓝径向渐变圆形底（r 31，圆外透明）；金色外圈（r 28.2，描边 2.6）；中央金色光晕；八条等分的放射状金色短街道（userSpaceOnUse 线性渐变，由内向外淡出，止于外圈内侧）；中央深色圆环（金色描边）内为绿色球场椭圆。取自开屏俯瞰城市的中央体育场与放射街道。源文件 `logo-hub.svg`，线上文件 `public/favicon.svg` 与之一致；`public/apple-touch-icon.png`（180×180）由 `tools/render-icons.mjs` 用 Playwright 渲染，可重复运行，不进构建流程。7 套候选（城心光轮、霓虹 NC、水岸天际线、亮窗 N、夜月光环、高楼 N、弯月）中由用户选定本套；之后按用户要求改为圆形、加外圈并精简（街道变短、等分），16 px 下仍能辨认外圈和中心球场。

## 组合标
LOGO + 英文字标“NIGHT CITY”（粗体、字距约 .16em）+ 暗色小字“built on Arc”，用于地图总览品牌区、球场品牌区与开屏，中英文界面一致，不含中文；品牌区下方说明文字仍随语言切换。

## 标签页标题
`src/page-title.js` 统一生成：总览“Night City · built on Arc”，场所“<场所英文名> · Night City”（英文名取自现有场所文案，如 Central Stadium、Screening Room），独立游戏页“<游戏英文名> · Night City”。切换界面语言不改变标题；离开场所恢复总览标题。

## 已知
手机竖屏（390px）球场品牌区变高后，USDC 一行会被比分牌压住；手机端适配暂缓。
