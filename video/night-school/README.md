# Arc 夜校 · 视频工程

16 集共用一套引擎和角色，每集一个子目录（`ep01-arc-basics/` 等）放 `script.json`、`scenes/` 和 `cover.html`。
内容依据：`docs/plans/2026-12-09-arc-explainer-videos-design.md`；制作说明：`docs/plans/2026-12-09-arc-night-school-production-guide.md`。
配音、录屏、BGM 和渲染结果在 `assets/`、`out/`，不进 git。

## 目录

| 路径 | 作用 |
|---|---|
| `index.html`、`src/style.css` | 黑板版画面和固定元素（右上 Night City · built on Arc、LESSON 标题、左下非官方科普、底边淡色滚动的作者署名） |
| `cover.html` | 全系列统一封面模板：`cover.html?ep=<集目录>`，读 script.json 的 lesson、title、zhTitle、cover |
| `tools/build-ep.sh` | 一集出片（配音和城里实拍做好以后）：时间轴 → 混音 → 字幕 → 封面 → 4K60 渲染（自动续渲）→ 合成 → 网站版 |
| `src/core.js` | 时间轴内核（来自 warm-paper-explainer 技能，未改） |
| `src/cast.js` | U 老师、小 402：形象逐笔移植自定稿 `chars.js`，加了眨眼、说话口型、走路弹跳、气泡 |
| `src/ui.js` | 卡片、胶囊、数据框、章节标题、图标，以及全系列固定的实体颜色 |
| `src/main.js` | 入口：`index.html?ep=<集目录>&t=<秒>` |
| `tools/` | 配音、回听、时间轴、渲染、混音、字幕、封面、城里录屏 |

## 全系列固定的实体颜色

| 实体 | 颜色 |
|---|---|
| USDC | 蓝 `#4f95f5` |
| 波动代币（ETH 等） | 橙 `#f2994a` |
| 验证者 | 紫 `#8f63d2` |
| 区块 | 黄色大巴 `#ffd23f` |
| 实测数字 | 青 `#3ef2e0` |
| 结论 / 强调 | 霓虹粉 `#ff4fa3` |
| 销毁、清算、风险 | 火焰橙红 `#ff6b4a`（`C.fire`） |
| 现金、通过、到账 | 绿 `#3fbf7f`（`C.cash` / `C.ok`） |
| 跨链证明（attestation） | Arc 青 `#3ad6ff`（`C.arcCyan`） |
| EURC | 紫 `#8f63d2`（与验证者同色，两者不在同一集同框） |
| cirBTC | 橙 `#f2994a`（沿用波动代币色） |

## 一集的命令（以第 1 集为例，都在本目录运行）

```bash
export EP=ep01-arc-basics
PY=~/venvs/xiaochen-tts/bin/python
HF_HUB_OFFLINE=1 $PY tools/tts.py                 # 配音（只重做文本变动的句子；--only 3,7 --seed 7 重做个别句）
HF_HUB_OFFLINE=1 $PY tools/asr_check.py           # 英文回听核对
node tools/timeline.mjs                           # 时间轴
node tools/record-city.mjs council "?place=council&lang=en"        # 城里实拍（先在仓库根目录 npm run build）
node tools/record-city.mjs clock "?place=map&focus=clock&lang=en"
node tools/render.mjs --stills 3,20,40            # 抽帧检查
$PY tools/mix.py                                  # 混音（配音 + 哔哔/死机/下课铃 + BGM，-16 LUFS）
node tools/render.mjs --video --scale 2 --fps 60 --workers 5      # 4K60 无声画面
node tools/vtt.mjs && node tools/shot-cover.mjs   # 字幕与封面
```

合成与网站版：

```bash
O=out/$EP
ffmpeg -i $O/video_silent.mp4 -i $O/mix.wav -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart $O/${EP}_4K60.mp4
ffmpeg -i $O/${EP}_4K60.mp4 -vf scale=1920:1080:flags=lanczos -r 30 -c:v libx264 -preset slow -crf 22 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart $O/web/$EP.mp4
```

## 发布：网站版放在 Cloudflare R2

成片不进仓库。网站版（每集 `web/` 下的 mp4、jpg、en.vtt、zh.vtt）放在 R2 桶 `night-school-web`，通过自定义域名对外提供；4K 母版只留在本地。

| 项目 | 设置 |
|---|---|
| 访问地址 | `https://video.captain-dock.xyz/night-school/<集目录>/<集目录>.mp4`（同目录下 .jpg、.en.vtt、.zh.vtt） |
| 域名 | `captain-dock.xyz` 的 DNS 由 Cloudflare 解析，网站记录是灰色云朵直连 Vercel；`video` 由 R2 自定义域名自动生成，橙色云朵 |
| r2.dev 公共地址 | 关闭，只能走自定义域名 |
| CORS | 任意来源 GET、HEAD，暴露 Content-Length、Content-Range、Accept-Ranges |
| 缓存 | `public, max-age=31536000, immutable`，替换某一集时换文件名（如 `-v2`），不要同名覆盖 |
| 上传凭据 | R2 的 Account API token，只给 Object Read & Write 且只限这个桶；rclone 远端名 `r2`，配置在本机 `~/.config/rclone/rclone.conf`，不进仓库 |

上传一集（rclone 1.76，在本目录运行；`no_check_bucket=true` 已写进远端配置）：

```bash
EP=ep01-arc-basics
CC="Cache-Control: public, max-age=31536000, immutable"
rclone copy out/$EP/web r2:night-school-web/night-school/$EP --include "*.mp4" --header-upload "Content-Type: video/mp4" --header-upload "$CC"
rclone copy out/$EP/web r2:night-school-web/night-school/$EP --include "*.jpg" --header-upload "Content-Type: image/jpeg" --header-upload "$CC"
rclone copy out/$EP/web r2:night-school-web/night-school/$EP --include "*.vtt" --header-upload "Content-Type: text/vtt; charset=utf-8" --header-upload "$CC"
rclone check out/$EP/web r2:night-school-web/night-school/$EP --one-way
```

R2 不能原地改已上传文件的缓存头：要改就先服务端复制到临时前缀并用 `-M --metadata-set "cache-control=…"` 写新值，再复制回原路径，最后删掉临时前缀。

放映厅（`src/cinema/catalog.js`）默认从上表地址取片。构建变量 `VITE_CINEMA_MEDIA_BASE` 可覆盖 `night-school` 根地址，显式设为空字符串时暂停所有集的放映。第 13、15、16 集的深链仍用 `ep13-token-launch`、`ep15-assets-nft`、`ep16-card-payments`，取片分别用 `ep13-launch`、`ep15-assets`、`ep16-cards`。

## 这台电脑的环境

| 依赖 | 位置 |
|---|---|
| 晓辰音色 | `~/Downloads/晓辰本地复刻/`（或设 `WPE_TTS_DIR`） |
| Qwen3-TTS 模型 | `~/models/Qwen3-TTS-12Hz-1.7B-Base-4bit/`（或设 `WPE_TTS_MODEL`） |
| 配音与回听 Python | `~/venvs/xiaochen-tts`（mlx-audio 0.6.0 + faster-whisper） |
| Playwright | 仓库根目录 `npm ci` |
| BGM | `assets/bgm.mp3`：Kevin MacLeod《Lobby Time》，CC BY 4.0，片尾已署名 |

## 注意

- 配音说英文：`lang_code=english`，语速 1.2 倍（作者要求比默认稍快），并切掉首尾静音，句间停顿由时间轴统一控制。
- 读法：USDC 写成 “U S D C”，EVM 写成 “E V M”，数字写成英文读法。Whisper 会把 gwei 听成 “gui”、把 Council 听成 “console”，这两处试过几种写法都一样，属于识别问题，可以忽略。
- 小 402 的行在 `script.json` 里写 `"bot": "<表情>"` 和 `dur`，不配音，画面出气泡、音轨出“哔哔”；`"sfx": "crash" | "bell"` 给这一句前面加死机长音或下课铃。
- 城里实拍：生产站目前只部署了球场，不夜城在 `feat/arc-night-city` 分支，所以先用本地构建录（读的同样是主网实时数据）。城市上线后改录生产站。
