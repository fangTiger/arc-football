# 下课以后 · After Class —— 动画工程

原创搞笑短剧，作者个人作品，非官方，与 Circle 无关联。系列设计见 `docs/plans/2026-12-11-after-class-design.md`，第 1 集剧本见 `docs/video/after-class/ep01-here-script.md`。

## 做法

- 每一帧都是时间 t 的纯函数：HTML/CSS/SVG 场景由 Playwright 逐帧截图，再用 FFmpeg 编码。
- 两种演法：一镜到底（`script.json` 写 `"stage": "stage.js"`，整集一个场景，镜头只推拉；第 1 集 v5 起用这种），或按镜头硬切（`shots/sNN.js`）。
- 同一套场景用 `?lang=zh|en` 出中英两版：字幕、道具上的字都跟着换。段落时长随该语言的配音自动伸缩。
- 配音用本机 Qwen3-TTS Base 复刻模型：U 老师用晓辰音色，其他角色用 AISHELL-3（Apache-2.0）公开授权录音做参考。每句换几个随机种子，用语音识别回听，挑出最好的一版。
- 音效全部用代码合成（`tools/sfx.py`）。BGM 是 Kevin MacLeod《Lobby Time》（CC BY 4.0），片尾署名。

## 目录

| 路径 | 作用 |
|---|---|
| `index.html`、`src/` | 画布、时间工具（`core.js`）、角色（`svg.js` 定稿形象，`cast.js` 演员封装）、道具（`props.js`）、入口（`main.js`） |
| `ep01-here/script.json` | 第 1 集剧本数据：段落 b1–b4 与片尾、台词（谁说、中英字幕、朗读文本、后期变体）、音效时间点、封面取哪一句 |
| `ep01-here/stage.js` | 第 1 集一镜到底的全部画面：站位、镜头推拉、道具跟台词出现 |
| `tools/voices.json` | 角色音色：参考录音与后期滤镜 |
| `tools/voicelib.py`、`tools/tts.py` | 配音：多种子选优 + 回听打分；按语言逐句合成 |
| `tools/timeline-lib.mjs`、`tools/timeline.mjs` | 时间轴排程（单测在 `tests/after-class-timeline.test.mjs`） |
| `tools/sfx.py`、`tools/mix.py` | 合成音效、混音（-16 LUFS） |
| `tools/render.mjs`、`tools/vtt.mjs`、`tools/build-ep.sh`、`tools/build-web.sh` | 逐帧渲染（`--nosub` 不烧字幕）、字幕、一键出片、放映厅版 |
| `tools/voice_audition.py`、`tools/audition_page.py` | 选音色时用的试音工具 |
| `assets/`（不进 git） | `bgm.mp3`、`voice-src/aishell3/`（参考录音） |
| `out/`（不进 git） | 配音、时间轴、混音、静帧、成片 |

## 出片

```bash
# 1. 配音（Apple Silicon，在仓库根目录运行；文本没变的句子会跳过）
VLANG=zh EP=ep01-here HF_HUB_OFFLINE=1 ~/venvs/xiaochen-tts/bin/python video/after-class/tools/tts.py
VLANG=en EP=ep01-here HF_HUB_OFFLINE=1 ~/venvs/xiaochen-tts/bin/python video/after-class/tools/tts.py
#    某句不满意：--redo b2-3 --seeds 7,13,21

# 2. 一键出片（在 video/after-class 下运行）
VLANG=zh tools/build-ep.sh ep01-here
VLANG=en tools/build-ep.sh ep01-here
# 成片：out/ep01-here/<lang>/ep01-here-<lang>.mp4（烧录字幕，发 B 站、X、YouTube），另有 cover.png 和 .vtt 字幕

# 3. 放映厅版（不烧字幕，字幕由网站播放器显示）：out/ep01-here/web/after-class-ep01-here.<lang>.{mp4,vtt,jpg}
tools/build-web.sh ep01-here
#    上传到放映厅媒体桶的 night-school/after-class-ep01-here/ 目录（上传命令见 video/night-school/README.md 的 R2 一节）

# 预览某一时刻：起本地静态服务后打开 index.html?ep=ep01-here&lang=zh&t=30
VLANG=zh node tools/render.mjs --stills 12.5,30
```

## 改动约定

- 台词改在 `script.json` 里，改完重跑配音和出片。台词必须说人话（见系列设计 §1）。
- 一镜到底：`stage.js` 导出 `build(root, 段落)`，返回 `全局秒 => void`；用 `段落.gc(i)` / `ge(i)` / `gm(i, 比例)` 取第 i 句开始、结束、中间的全局秒。
- 按镜头硬切：镜头放到 `<集>/shots/`，导出 `build(S)`，返回 `(镜头内秒, 全局秒) => void`。
- 少即是多：一集一个场景、三个以内角色、对白把前因后果说出来（第 1 集 v4 两分多钟 25 个硬切，作者看完的意见是割裂、看不懂）。
- 角色外形只认 `src/svg.js`（从定稿原样移植）。要改形象，先改 `docs/plans/assets/` 里的定稿，再同步过来。
