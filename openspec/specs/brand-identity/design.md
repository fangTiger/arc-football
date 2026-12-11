# 品牌标识设计

## LOGO“夜路灯”
64×64 视框，纯色、无渐变无光晕：深夜蓝圆形底（#101a2a，圆外透明）；白色（#f2f5fb）挑臂灯杆，内侧圆角；灯臂下方一块暖金色（#ffd166）梯形灯光。颜色全部取自页面主题（深夜蓝面板、--txt 白、--gold 暖金）。源文件 `logo-hub.svg`（沿用旧文件名），线上文件 `public/favicon.svg` 与之一致；`public/apple-touch-icon.png`（180×180）由 `tools/render-icons.mjs` 用 Playwright 渲染。

设计过程：先后试过发光“城心光轮”、多套扁平候选和 Codex 的 6 套极简候选，用户选定“街灯”造型并要求贴合主题色；加入弧形灯臂、硬币灯头等 Arc/USDC 暗示的版本被否（像水龙头、像吊着东西），最终回到最简的这一版。不使用 Arc、USDC 官方图形。

## 字标
页面内不显示 LOGO 图形，只用英文字标“NIGHT CITY”（粗体、字距约 .16em）+ 暗色小字“built on Arc”，用于地图总览品牌区、球场品牌区与开屏，中英文界面一致，不含中文；品牌区下方说明文字仍随语言切换。

## 标签页标题
`src/page-title.js` 统一生成：总览“Night City · built on Arc”，场所“<场所英文名> · Night City”（英文名取自现有场所文案，如 Central Stadium、Screening Room），独立游戏页“<游戏英文名> · Night City”。切换界面语言不改变标题；离开场所恢复总览标题。

## 已知
手机竖屏（390px）球场品牌区变高后，USDC 一行会被比分牌压住；手机端适配暂缓。
