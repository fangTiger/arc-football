# 设计：声音、双语与标识位

## 声音（src/audio/sound.js）
- 信号链：各音源 → `sfx` / `bgm` / `crowd` 三条总线 → 体育场混响（程序生成的 2.6 秒衰减噪声脉冲，ConvolverNode）与干声并联 → 压缩器 → `master` → 分析器（测试用 RMS）→ 输出。
- 观众底噪：4 秒粉红噪声缓冲循环，经带通（约 900Hz）+ 慢速 LFO 起伏；`excite`（比赛激动程度）实时推高音量和滤波频率。
- 音效全部用振荡器 + 噪声包络合成：踢球 = 正弦 140→45Hz 下滑 + 短噪声咔哒；射门更重；进球 = 噪声欢呼 4 秒长包络 + 号角和弦；扑出 = 带通下滑的"唉"；裁判哨 = 2.9kHz 正弦 + 30Hz 颤音调频。
- 背景音乐：原创 8 小节 D 大调循环，96 BPM。铜管音色 = 两个失谐锯齿波经包络低通；人群合唱 = 6 个失谐锯齿声部经"oh"元音共振峰（约 500Hz / 850Hz 带通）；大鼓 + 拍手节奏。采用 lookahead 调度器（每 50ms 调度未来 200ms 的音符）。旋律为本项目原创，不取材任何现有曲目。
- 自动播放：页面打开时不创建 AudioContext；偏好默认开，首次任意点击/按键（捕获阶段监听，声音/音乐按钮除外）时创建并 resume；偏好写 localStorage（try/catch）。页面隐藏时 suspend，调度器发现时间落后就跳过积压音符。
- 外部 BGM：开启声音时 `fetch('audio/bgm.mp3', HEAD)`，响应为 audio/* 才用 `<audio loop>` + MediaElementSource 接入 bgm 总线，否则用合成音乐。

## 双语（src/i18n.js）
- `t(key, vars)` 查字典，`{x}` 占位替换；`lang()`、`setLang(l)`；默认 `en`，优先级：URL `?lang` > localStorage > 默认英文。
- 静态 DOM 用 `data-i18n` / `data-i18n-title` / `data-i18n-html`（仅内置字典里的固定 HTML，不含链上数据）；切换时 `applyStatic()` 重写，并 `bus.emit('lang')`：HUD 重建统计标签、重绘动作列表标签、比分牌文字；详情卡若打开则用当前转账重新渲染；LED 新内容按新语言，旧内容自然滚走。
- 映射原因 `reasonText` 改为在详情卡打开时按当前语言现算（引擎只保存 `prevMax/histSize` 等原始参数），这样切换语言后原因也跟着变。

## 标识位
- `#partner`：USDC 文字徽标（内联 SVG 通用硬币 + "USDC" 文字）+ "×" + `<img>`。启动时分别尝试加载 `brand/usdc.(svg|png)` 与 `brand/partner.(svg|png)`，onload 才显示，onerror 回退：USDC 用内置硬币，合作方位隐藏并显示「Live USDC on Arc」。
- 有合作方图片时声明追加"与 Arc、Circle 及任何俱乐部无关联"。
