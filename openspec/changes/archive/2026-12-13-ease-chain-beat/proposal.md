# Change: 链上节拍降低难度

## Why
用户反馈《链上节拍》太难：判定窗口偏窄、普通难度从第 3 章起就进入密集谱面、一次 Miss 连击清零，新手很难玩下去。

## What Changes
- 判定窗口放宽：Perfect ±60 ms、Great ±110 ms、Good ±160 ms（原 45/90/135）
- 音符下落时间延长：简单 3.0 s、普通 2.6 s、困难 2.0 s（原 2.6/2.2/1.7）
- 谱面整体降一级：简单 −2（高潮段保底 L1）、普通 −1、困难 0；第 3 章起只有普通和困难 +1，上限 L3（困难 L4）
- 双押只在高潮段出现，每小节最多 1 个；普通只在高潮段第 1、5 小节预留；简单不出双押
- Miss 不再清零连击，而是减半（向下取整）；倍数按新连击重算
- 长按尾部更宽容：按住到总长 80% 以上即判 Perfect，60%–80% 判 Great，不足 60% 判 Miss
- 第 1 章每条轨道在音符到达前 0.4 秒亮起对应键位提示（低闪烁模式只改颜色）
- 默认难度保持“普通”，介绍卡给“简单”加一句“第一次玩推荐”（英文 Best for beginners）

## Impact
- Affected specs: minigame-beat
- Affected code: src/minigames/beat/{judge.js,chart.js,song.js,scene.js,ui.js,copy.js}、tests/beat-*.test.mjs、tests/e2e 中链上节拍相关用例
