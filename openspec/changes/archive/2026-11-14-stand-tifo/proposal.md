# Change: 看台拼图（Tifo）与站点配置文件

## Why
用户希望观众席更个性化，在看台上拼出 USDC 和合作球队的标识或字样。另外，线上页面为了探测可选的标识和自备音乐会产生 5 个 404 请求，需要改成读配置文件。

## What Changes
- 新增看台拼图：远端看台拼出蓝底"USDC"+硬币+ARC 字样，两端球门后看台拼出两队队色条纹；卡片马赛克质感，举起时有从一侧扫到另一侧的翻卡波浪。开场、进球后、新一场开球时举起，平时约每 150 秒举一次，每次约 20 秒；平时放下，避免长期遮住看台闪光。
- 合作方标识：`site.json` 里设置了 `partnerLogo` 时，远端拼图右侧显示"× 合作方标识"；设置 `tifo` 时用整张自定义图片替换远端拼图。项目默认不附带任何球队标识文件。
- 新增 `public/site.json`：`usdcLogo`、`partnerLogo`、`tifo`、`bgm` 四个可选项，替代对 `brand/*`、`audio/bgm.mp3` 的逐个探测，线上不再有 404。

## Impact
- Affected specs: stadium-render（新增拼图）、tx-presentation（标识位改为读配置）
- Affected code: 新增 src/render/tifo.js、src/site.js、public/site.json；修改 src/main.js、src/ui/badge.js、src/audio/sound.js、tests/e2e.mjs、README.md
