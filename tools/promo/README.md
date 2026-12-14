# 不夜城宣传片 v2

第二版为 120 BPM、135 小节、270 秒。段落、动作重拍、旁白留白和结束卡由 `beatmap.json` 定义。录制保留英文界面，英文旁白逐句配中英字幕。导演、音轨和成片使用此次拍次及 v2 输出路径。

## 构建与录制

需要 Node.js、Playwright Chromium、FFmpeg 和 FFprobe。用当前分支重建并启动 8960。预览服务读取 `dist/`，将同源 API 请求转发线上。导演记录链接、拍次、画面稳定时间、操作、交易来源和实际帧率。只使用公开主网的只读 RPC，阻止写入及站点远端 WebSocket。

```sh
env NODE_OPTIONS=--max-old-space-size=4096 perl -e 'alarm shift; exec @ARGV' 300 npm run build
perl -e 'alarm shift; exec @ARGV' 4500 node --max-old-space-size=2048 tools/promo/preview.mjs
perl -e 'alarm shift; exec @ARGV' 240 node --max-old-space-size=4096 tools/promo/director.mjs S5 --take v2-1
```

- 录制从 8960 的 `capture=1` 模式开始。除开场外，先确认加载页淡出并等起始画面稳定 1.5 秒。原生加载画面只在 S1 使用，冷开场使用本轮真实拍次。
- `shots.js` 定义核心动作，`extra-shots.js` 定义新增亮点。漫游电影预设通过 `window.__debug.promoCamera` 选择，翻滚、俯冲、穿梭仍用站点实际操控。
- S6 的外景使用场所深链就位，记录真实事件与光圈匹配情况。单次事件等待最多 60 秒。售货机巷可用真实历史详情，并在元数据记录回退。
- 时光机优先使用近一小时公开原生 USDC 转账的最大一笔。历史回放与实时演出在元数据中分开。查地址仅使用公开地址。关注的公开地址保存于录制用的临时浏览器上下文。
- 导演用 CDP 和 Metal 录制 1920×1080，按时间戳转为 60 fps。异机 GPU 不可用时可选择 `--method avfoundation --crop 宽:高:左:顶`，先授予录屏权限，保持 Chromium 前台无遮挡，并以实际录屏像素填写裁剪。

## 旁白、配乐和合成

`narration.json` 排定晓辰英文旁白与中译。在预定整小节或半小节入场，实际样本时长约束字幕与混音。默认离线复用已验证文案的音频，`--only` 可重做指定句。音色参考和模型可用 `PROMO_TTS_DIR`、`PROMO_TTS_MODEL` 覆盖。

```sh
env HF_HUB_OFFLINE=1 PYTHONDONTWRITEBYTECODE=1 perl -e 'alarm shift; exec @ARGV' 600 \
  /Users/captain/Documents/Codex/2026-10-20/https-www-bilibili-com-video-bv1ggje6aehx/work/qwen-venv/bin/python tools/promo/tts.py
perl -e 'alarm shift; exec @ARGV' 600 node --max-old-space-size=4096 tools/promo/music.mjs
perl -e 'alarm shift; exec @ARGV' 1650 node --max-old-space-size=4096 tools/promo/assemble.mjs --music a
perl -e 'alarm shift; exec @ARGV' 1050 node --max-old-space-size=4096 tools/promo/publish.mjs
```

配乐在 `output/promo/music-v2/`，A 为港区脉冲，B 为深雾信标，`sfx.wav` 是代码合成的独立音效轨。旁白在 `voice-v2/`，`timeline.json` 可查到每句的实际时长和窗口。

`edit.json` 通过 `take` 选择拍次，通过 `source` 引用另一段的本轮素材。可用 `in`、`speed` 设入点和速度，或通过 `slices` 分片变速。每个分片的 `at` 是源素材时间，`duration` 是成片时长，`speed` 是播放倍率。合成前会确认分片长度、加载页状态与旁白窗口。封面用 `cover.segment` 与 `cover.at` 选择飞行或终章的帧。

母版、发布版、封面和全片段首/段中总览分别为 `night-city-v2.mp4`、`night-city-v2-x.mp4`、`night-city-v2-cover.jpg`、`v2-grid.jpg`，均写到 `output/promo/`。发布版为 1080p60、H.264 High、CRF 20、AAC 192 kb/s，开启 `faststart`，验证目标 180 MB 和不超过 −1 dBTP 的解码后真峰值。
