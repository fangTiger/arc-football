# 实施清单

- [x] 先写 `tests/xmas-carol-scores.test.mjs`，验证白名单、音域和小节时值，再实现 `src/season/xmas/audio/scores.js`。
- [x] 先写 `tests/xmas-carol-scheduler.test.mjs`，验证格点、幽灵音、装饰音、暂停恢复和轮播，再实现 `src/season/xmas/audio/scheduler.js`。
- [x] 先写 `tests/xmas-carol-audio.test.mjs`，验证合成上限、音频门控、仪式和树灯，再实现 `src/season/xmas/audio/synth.js`、`index.js` 及 `src/audio/sound.js` 挂接。
- [x] 逐文件运行新增单测，回归现有声音单测并限时构建，核对进程清理。
- [x] 在 `results.md` 记录验证结果和 A 路接线契约。
