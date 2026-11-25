# Change: 背景音乐提速加段落、默认开声、Circle × Chelsea 合作说明

## Why
用户反馈背景音乐不够激情，希望声音默认开启；Circle（USDC 发行方）自 2026/27 赛季起是 Chelsea FC 的主要合作伙伴和胸前广告赞助商（2026-08-28 双方官方公告），用户希望页面体现这层合作。

## What Changes
- 背景音乐：96 → 132 BPM；16 小节循环分 A 段（人群合唱 + 反拍铜管）和 B 段（切分铜管主旋律 + 人群"嘿！"）；完整鼓组（四拍底鼓、二四拍军鼓和掌声、反拍踩镲、段首镲片、段尾鼓点过门）；八度跳动低音；A 段末尾噪声上扬推进 B 段。仍为原创。
- 默认开声：页面加载时就尝试启动音频；浏览器不允许时挂起，并在比分牌下方显示"点击任意位置开启声音"提示，首次交互后自动出声。
- 品牌区和帮助面板加一句事实性的合作说明，链接到 Chelsea 官网公告；不使用任何队徽图片。
- **MODIFIED** 合规声明：允许以事实陈述的方式提及 Circle × Chelsea FC 的真实合作并注明本页与其无关联。

## Impact
- Affected specs: stadium-audio、tx-presentation
- Affected code: src/audio/sound.js、src/i18n.js、src/main.js、index.html、src/ui/hud.css、tests/e2e.mjs
