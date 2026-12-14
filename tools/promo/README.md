# 不夜城宣传片工具

`beatmap.json` 定义 120 BPM、每小节四拍、62 小节的段落和英文标记。旁白在 `narration.json` 定位到整或半小节。素材动作在 `shots.js` 编排，最终使用英文站点画面、英文旁白和中文字幕。

## 本地录制

需要 Node.js、已安装的 Playwright Chromium、FFmpeg 和 FFprobe。先构建分支，再启动 8960 预览。预览脚本使用 `dist/`，将 `/api/` 转发线上。若 8960 已有同分支的预览服务，导演脚本也会在临时浏览器上下文把同源 API 转发到线上，已有进程可以继续使用。浏览器只发只读请求，主网 RPC 直连原公开端点。

```sh
env NODE_OPTIONS=--max-old-space-size=4096 perl -e 'alarm shift; exec @ARGV' 300 npm run build
perl -e 'alarm shift; exec @ARGV' 600 node --max-old-space-size=2048 tools/promo/preview.mjs
```

```sh
perl -e 'alarm shift; exec @ARGV' 240 node --max-old-space-size=4096 tools/promo/director.mjs S8 --take local-trial
perl -e 'alarm shift; exec @ARGV' 600 node --max-old-space-size=4096 tools/promo/director.mjs S6 --take local-trial --seconds 12
```

- 默认目标为 `http://127.0.0.1:8960`，可用 `--base URL` 覆盖。站点始终以 `capture=1&lang=en` 打开主网。试录的 `take` 名含 `trial` 时每镜头限制在 20 秒，已有同名文件不会覆盖。
- 只有 S1 录制加载页。其他段落等 `#city-boot` 淡出结束并确认不可见。起始机位就绪后再留 1.5 秒给浏览器提交画面。拍次 JSON 保存 `bootHiddenAt`、`startViewReadyAt` 和 `recordingStartedAt`，均为毫秒时间戳。S8 合成时也核验查地址预检面板关闭后的等待时间。
- S6 可指定单一场所，如 `S6:mint`。单独传 `S6` 时先在页面读取近十分钟场所活动，按可得计数排序。覆盖不完整的计数会标注。外景通过 `focus` 深链提前对准场所，录一个小节后进场。实况等待最多 60 秒，等待不会写入视频。室内用场景投影光圈打开详情，无法命中时退回场所列表或空态，原因写入同名 JSON。
- S7 先读取官方回放曲线。官方不可用时，使用原生 USDC 真实转账日志构建近一小时计数与最大转账的回放输入。可显示灯塔光束时直接录制光束，其余情况记录最大金额场景，并在 JSON 留下金额、时间和来源。
- S8 对最近一小时转账计数排名，以 `eth_getCode` 确认可用合约并排除外部钱包的 EIP-7702 委派标记。导演在录制前确认场所足迹，素材中再走一遍查地址和点击足迹的交互。

默认用 CDP 无界面 Chromium，以 Metal 渲染 1920×1080 JPEG，按照真实帧时戳转为 60 fps H.264 MOV。JSON 分别记录进场和室内的收帧数与最长帧间隔。若漫游或飞行低于约 45 fps 或明显顿挫，可改用 AVFoundation。先在 macOS 的屏幕录制设置授权终端，再将 Chromium 放在主屏前台且保持无遮挡。设备为 `Capture screen 0`，`--crop 宽:高:左:顶` 以实际录屏像素为单位，包含 Retina 缩放。

## 离线旁白

```sh
env HF_HUB_OFFLINE=1 PYTHONDONTWRITEBYTECODE=1 perl -e 'alarm shift; exec @ARGV' 600 \
  /Users/captain/Documents/Codex/2026-10-20/https-www-bilibili-com-video-bv1ggje6aehx/work/qwen-venv/bin/python \
  tools/promo/tts.py
```

`PROMO_TTS_DIR` 和 `PROMO_TTS_MODEL` 可覆盖音色和模型目录。默认用晓辰参考音色、英文、种子 42，后处理去除首尾静音并在保留音高的前提下调至 1.05 倍速。默认复用文字与音色均未变的 WAV；用 `--only n3,n7 --seed 43` 可重做指定句。清单保存在 `output/promo/voice/manifest.json`。合成前检查每句时长、与下一句之间的 0.3 秒间隔和起飞留白。完整检查结果在 `output/promo/voice/timeline.json`。

## 合成

```sh
perl -e 'alarm shift; exec @ARGV' 300 node --max-old-space-size=4096 tools/promo/music.mjs
perl -e 'alarm shift; exec @ARGV' 600 node --max-old-space-size=4096 tools/promo/assemble.mjs --music v2
```

三版配乐为纯代码合成的 Darksynth、Outrun 和 Minimal Techno，附 30 秒 MP3 试听。`edit.json` 选择各段拍次和入点，`speed` 默认为 1。缺段显示纯色段名，短素材定格补足。配乐在旁白期间压低 8 dB，起落各 150 ms，旁白做高通、轻压缩和短混响。中文逐句字幕按实际 WAV 时长出入，各自淡入淡出 120 ms。结束卡从第 57 小节淡入。母版为 `output/promo/night-city.mp4`。

## 正式交付

S4 可为第二条拍次加 `--variant alternate`，飞行也支持同一选项。用 `edit.json` 指定选中拍次和 `cover` 的段内帧时间。合成会在编码前校验所有非 S1 素材的加载页时间戳，无记录或稳定时间不足会报错。产物包括母版、1920×1080 封面、`final-check-*.png` 和每段各取段首与段中一帧的 `final-grid.jpg`。发布版 `output/promo/night-city-x.mp4` 从母版转码，使用 H.264 High、60 fps、CRF 20、AAC 192 kb/s 及 `+faststart`。导出时核验体积在 120 MB 内，解码真峰值不超过 −1 dBTP。

```sh
perl -e 'alarm shift; exec @ARGV' 600 node --max-old-space-size=4096 tools/promo/assemble.mjs --music v2
perl -e 'alarm shift; exec @ARGV' 600 node --max-old-space-size=4096 tools/promo/publish.mjs
```
