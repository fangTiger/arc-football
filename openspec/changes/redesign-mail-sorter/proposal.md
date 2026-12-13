# Change: 分拣邮差重做为《极速邮差》

## Why
用户反馈《分拣邮差》“一点也不好玩”：只能左右选袋再按空格，操作单一，没有成长和对抗。游戏厅里最受欢迎的是《合成大牛马》，好玩在直接操控、看得见的成长、成长即风险、混乱的 AI 和短局称号。重做要借用这些要素。

## What Changes
- **BREAKING** 玩法从“传送带分拣”改为“开车捡信、拖信件长龙、开进同币种邮筒批量投递”，90 秒、不设命数
- 新增抢单车 AI、冲刺撞散、散落信件可抢、30/60 秒升级、邮筒换位、末班车双倍
- 一次投递同币种封数越多倍数越高（×1/×2/×3/×5），大额包裹与金色实时信加成
- 新手引导改为三步说明卡 + 不计时练习（捡 3 封 EUR 信送进 EUR 邮筒）+ 常驻大字目标与邮筒箭头
- 称号五档、1～3 星；显示名改为《极速邮差》/ Mail Rush，id 与目录不变
- 数据来源、隐私和预算沿用现状

## Impact
- Affected specs: minigame-sorter（玩法、信件来源、画质）
- Affected code: src/minigames/sorter/{rules.js,scene.js,index.js,copy.js,audio.js,style.css}（feed.js 基本复用）、src/venue/arcade/{catalog.js,screens.js}、tests/minigame-sorter-*.test.mjs、tests/e2e-city.mjs 中分拣邮差用例
- 设计详见 docs/plans/2026-12-13-arcade-games-tuning-design.md 第 3 节
