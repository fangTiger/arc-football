# 下课以后 · 第 1 集《到！》制作计划

> **给执行者：** 按任务顺序推进，每步用复选框（`- [ ]`）记录。依据：系列设计 `2026-12-11-after-class-design.md`，剧本 `docs/video/after-class/ep01-here-script.md`（v4），分镜 `docs/plans/assets/after-class/storyboard/`。

**目标**：做出第 1 集《到！》中文版、英文版两条横屏成片（约 2 分钟，1080p），各带字幕和封面。

**架构**：沿用夜校的思路，每一帧都是时间 t 的纯函数。HTML/CSS/SVG 场景先按时间轴逐帧截图，再用 FFmpeg 编码。和夜校不同的地方：
- 多角色、多音色配音，每句台词标明是谁说的。
- 镜头时长 = max(剧本给的最短时长, 台词实际排下来的长度)，所以英文版会按英文配音自动伸缩。
- 同一套场景通过 `?lang=zh|en` 切换语言：字幕、名牌、道具上的字都跟着换。

**技术栈**：Node 原生测试与 Playwright 截图、FFmpeg、Python。配音用本机 Qwen3-TTS Base 4bit 复刻，回听用 faster-whisper。

---

## 0. 已定决策

| 项 | 决定 |
|---|---|
| U 老师 | 晓辰复刻音色（`~/Downloads/晓辰本地复刻`），语速 1.15 |
| 小 402 | AISHELL-3 SSB0393（14 岁以下女声），升调 1.22，加一点电子颗粒感；“到”用“一二三，到！”合成后剪出最后一个字；三连喊靠后期升调、加音量 |
| 贩卖机 | SSB0261（26–40 岁男声），原声，不加处理 |
| 橙叔 | SSB0434（41 岁以上男声），原声 |
| 闪电 | SSB0394（14–25 岁男声），速度 1.15 |
| 窜天猴 | SSB0018（14–25 岁女声），升调 1.15 |
| 声音来源 | AISHELL-3（Apache-2.0）公开授权录音，片尾致谢 |
| BGM | Kevin MacLeod《Lobby Time》，CC BY 4.0，片尾署名 |
| 音效 | 全部用代码合成（numpy），不用外部音效素材 |
| 竖屏切片 | 横屏两版出片后再做（任务 9） |

音色是作者授权由 Claude 选定的（2026-12-11：“你看着选就行”）。

## 1. 文件结构

```
video/after-class/
├── index.html               # 画布：舞台 + 场景层 + 字幕层
├── src/
│   ├── core.js              # 时间工具：缓动、关键帧插值 K()、Shot 上下文、h()/place()
│   ├── cast.js              # 全部 8 个角色的 SVG（主角从夜校 cast.js 移植，配角从 docs/plans/assets/after-class/cast.js 移植）+ 屏幕脸覆盖层
│   ├── props.js             # 道具：价签、报错弹窗、卷轴、数字小人、门、小票、章、烟、名牌、气泡、彩蛋小字
│   ├── style.css
│   └── main.js              # 入口：读时间轴 → 构建镜头 → window.seek(t)
├── ep01-here/
│   ├── script.json          # 25 个镜头：min 秒、台词 {who, zh, en, sayZh?, sayEn?, bubble?, at?}
│   └── shots/s01.js … s25.js
├── tools/
│   ├── voicelib.py          # 配音公共函数：多种子选优 + 回听打分 + 后期滤镜（试音工具也用它）
│   ├── voices.json          # 角色 → 参考录音、后期滤镜
│   ├── tts.py               # VLANG=zh|en 逐句合成到 out/<EP>/<lang>/audio/
│   ├── timeline-lib.mjs     # 纯函数：排时间轴（有单测）
│   ├── timeline.mjs         # 读 script + 配音清单 → timeline.json
│   ├── mix.py               # 配音 + 合成音效 + BGM → mix.wav
│   ├── vtt.mjs              # 字幕
│   ├── render.mjs           # 逐帧渲染（从夜校复制，加 lang 参数）
│   └── build-ep.sh          # 一键出片
├── assets/                  # 不进 git：bgm.mp3、voice-src/
└── out/                     # 不进 git
tests/after-class-timeline.test.mjs
```

## 2. 任务

### 任务 1：时间轴排程（先写测试）
- [x] 写 `tests/after-class-timeline.test.mjs`，覆盖以下情况：
  - 台词顺排，句间留 0.3 秒；
  - 镜头不短于 `min`；
  - `at` 能把台词钉在镜头内的固定秒数；
  - 气泡行（bubble）不需要配音，按 `dur` 占位；
  - 中英文字幕各取对应语言；
  - 镜头首尾相接，总时长等于各镜头时长之和。
- [x] 跑 `node --test tests/after-class-timeline.test.mjs`，确认失败。
- [x] 实现 `tools/timeline-lib.mjs` 的 `buildTimeline(script, durs, lang)`，跑测试确认通过。
- [x] 提交。

### 任务 2：剧本数据
- [x] 把 v4 剧本的 25 个镜头转成 `ep01-here/script.json`。镜头的 `min` 按剧本时间列取值。
- [x] 每句台词写清 `who`、`zh`、`en`；数字和缩写要单独写朗读文本，如 `sayZh: "四零二。"`、`sayEn: "Four-oh-two."`。

### 任务 3：配音
- [x] 把 `voice_audition.py` 里的选优逻辑抽成 `voicelib.py`。
- [x] 写 `tts.py`：
  - 按镜头、按句合成，文本没变的句子跳过；
  - 每句都用回听打分，得分低于 1.5 的在日志里标“需复查”；
  - 小 402 的三连喊从同一个“到”派生。
- [x] 中文、英文各跑一遍：`VLANG=zh`、`VLANG=en`，分别限时 40 分钟。
- [x] 检查清单里所有句子的得分和识别结果，低分句换种子重做。

### 任务 4：画面引擎
- [x] 写 `core.js`：
  - `K(track, t)`：关键帧插值，可设 x、y、缩放、旋转、透明度；
  - `Shot`：提供 `t0`、`t1`、`cue(i)`、`end(i)`、`at(rel)`。
- [x] 写 `cast.js`：
  - `actor(kind, opts)` 返回 DOM 节点，带 `setMood`、`setFace(html)`；
  - 说话时自动张嘴：U 老师换嘴型，其他角色做轻微弹跳。
- [x] 写 `props.js` 和 `style.css`。
- [x] 写 `main.js` 和 `index.html`。
- [x] 渲染器 `render.mjs`：从夜校复制，URL 加上 `lang`，输出到 `out/<EP>/<lang>/`。

### 任务 5：25 个镜头
- [x] 每 5 个镜头一批，按剧本“画面要点”和分镜草图实现。
- [x] 每批截 2–3 张静帧自查：
  - 构图；
  - 字有没有出框；
  - 中英文都看一遍；
  - 笑点动作有没有落在台词上。

### 任务 6：混音
- [x] 写 `mix.py`：配音按时间轴落位。
- [x] 合成剧本列出的全部音效：哈气、擦玻璃、叮、嘟、啪、咚、粉笔、8-bit 咕噜、嘶溜、收银机、报错、下滑长音、噗噗、噼啪、哗啦、哐当、蟋蟀、叮咚、翻页、合唱、划针、投币、风声、口哨、吐币、短路、小票打印、哨笛、爆炸。
- [x] BGM 侧链压低，片尾淡出，响度归一到 -16 LUFS。

### 任务 7：字幕、封面、出片
- [x] `vtt.mjs` 输出对应语言字幕。
- [x] 封面：选镜头 21（贩卖机“……到？”）的静帧加片名，存成 png。
- [x] `VLANG=<zh|en> build-ep.sh <EP>` 一键跑完：时间轴 → 混音 → 字幕 → 封面 → 1080p30 渲染 → 合成。

### 任务 8：验收
- [x] 两版成片各抽 25 帧（每个镜头中点一帧）拼成联系表自查。
- [x] 用 whisper 转写成片音轨，和台词逐句对照。
- [x] 检查音画同步：台词开始时角色要在画面里。
- [x] 检查音量：响度 -16 ±1 LUFS，峰值不超过 -1 dB。
- [x] 检查残留进程。

### 任务 9：竖屏切片
- [ ] 按剧本 §4.2 选镜头，`?layout=v` 改用 1080×1920 构图重新渲染。

## 3. 验收命令

```bash
node --test tests/after-class-timeline.test.mjs
cd video/after-class && VLANG=zh tools/build-ep.sh ep01-here && VLANG=en tools/build-ep.sh ep01-here
```

## 4. 验收结果（2026-12-11）

- 成片：中文版 2:19、英文版 2:23，1080p30，响度 -16.9 / -16.8 LUFS（目标 -16 ±1），峰值 -4.1 / -3.4 dBFS。
- 成片音轨逐句转写：台词都能听清，没被音乐和音效盖住。已修的问题有三处：
  - “唔唔”的闷声加重到听不出原句；
  - 镜头 22 补了一声“叮”；
  - 英文“robots see 402”换种子重做。
- 每个镜头中点抽一帧拼成联系表检查过；封面用镜头 21“……到？”。
- 已知小瑕疵：
  - 闪电的 “Ding!” 在配音里常被吞掉，靠音效“叮”补；
  - 英文三连喊变调后识别器听不出来，字幕照常显示。

## 5. 风险

- **单字台词不稳定**：用前缀剪切和多种子选优兜底；实在不行就保留气泡，同时出声。
- **英文带口音**：当作角色特色保留，作者有意见再换英文声源。
- **渲染耗时**：1080p30 约 3900 帧/版，5 个并行约 15 分钟；4K60 留到定稿后再做。
