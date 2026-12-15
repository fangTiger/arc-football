## 1. 歌单与播放

- [x] 1.1 在 `tests/xmas-carol-audio.test.mjs` 添加阶段、顺序播放、加载错误、暂停续播、午夜演出和清理的失败用例。
- [x] 1.2 在 `src/season/xmas/audio/recordings.js` 登记本地录音及其来源，选择阶段歌单。
- [x] 1.3 在 `recording-player.js` 和 `src/season/xmas/audio/index.js` 接入当前录音、异常顺延和合成后备，保留合成事件、午夜钟声及近场压低音量。在 `src/audio/sound.js` 提供同电平的干声入口。离场回收时保存播放位置并释放媒体资源。

## 2. 署名与交付

- [x] 2.1 补充 `src/world/about.js` 双语致谢及 `README.zh-CN.md` 节日歌单来源。
- [x] 2.2 在 `tools/check-bundle.mjs` 核对录音独立交付，排除 JS 内嵌和静态预取。节日按需资源为 117.873 kB gzip，维持 180 kB 参考上限。

## 3. 定向验证

- [x] 3.1 限时限内存运行 `tests/xmas-carol-audio.test.mjs` 及相关合成曲库和音频测试，31 项通过。
- [x] 3.2 构建并检查分块。在 `CITY_E2E_PORT=8962` 使用名称过滤运行节日录音和空间音乐用例，使用离线静音 MP3，两项通过。
- [x] 3.3 严格验证 OpenSpec，逐项核对规范与实现，并检查本次测试的进程已退出。
