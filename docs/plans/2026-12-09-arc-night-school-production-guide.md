# Arc 夜校 · 视频制作说明（换电脑后照此开工）

> 配套文档：`2026-12-09-arc-explainer-videos-design.md`（以下简称“设计文档”），所有内容决定都在那里。
> 本文件只讲“在另一台电脑上怎么做出来”。另一台电脑上的 Claude 没有本机的记忆，以这两份文档为准。

## 1. 开工前准备

1. **拉代码**：`git fetch && git checkout feat/arc-night-city && git pull`。
2. **确认视频技能在**：`~/.claude/skills/warm-paper-explainer/` 存在。如果没有，从原电脑复制整个目录，再按其中 `references/setup.md` 装好依赖（Playwright、FFmpeg、配音和回听的 Python 环境）。
3. **确认配音**：用“晓辰”音色（另一台电脑上已有），说**英文**旁白，全系列只用这一个音色。按技能说明设置 `WPE_TTS_DIR`、`WPE_TTS_MODEL`，运行时加 `HF_HUB_OFFLINE=1`。
4. **背景音乐**：技能默认的那首不适合夜校，已定为 Kevin MacLeod《Lobby Time》（incompetech.com，CC BY 4.0），全系列固定使用，放在 `video/night-school/assets/bgm.mp3`。片尾小字和网站上都要署名：Music: “Lobby Time” by Kevin MacLeod (incompetech.com) · CC BY 4.0。
5. **看一眼定稿素材**：`docs/plans/assets/arc-night-school/` 里的 `characters.png`（角色）和 `frame.png`（黑板画面）。在该目录运行 `node render.mjs` 能重新出图，说明环境没问题。

## 2. 发给另一台电脑上 Claude 的开工提示词

把下面这段直接粘贴给 Claude：

```text
我们要做“Arc 夜校 · Arc Night School”科普视频系列，先做第 1 集《What is Arc?》当样片。
请先完整阅读：
1. docs/plans/2026-12-09-arc-explainer-videos-design.md（内容决定，唯一依据）
2. docs/plans/2026-12-09-arc-night-school-production-guide.md（制作说明）
3. docs/plans/assets/arc-night-school/ 下的 chars.js、board.css、frame.html（角色和画面定稿）
然后用 warm-paper-explainer 技能制作，但按制作说明第 3 节替换掉技能的默认风格和结构。
第一步只写第 1 集的英文口播稿和中文字幕稿，给我过目，我点头后再做画面。
```

## 3. 和技能默认做法的不同（必须替换）

| 项 | 技能默认 | Arc 夜校 |
|---|---|---|
| 画面 | 米白暖纸底 | **夜校黑板版**：直接沿用 `board.css` 的底色、点阵、霓虹光晕、字体和固定元素（右上“Night City · built on Arc”、左上 LESSON 标题、左下“Unofficial explainer · 非官方科普”、底边淡色滚动的“Author: Captain@mycndota”） |
| 吉祥物 | 像素场记板 / 符纸 | **U 老师 + 小 402**，用 `chars.js` 里的 `coinSVG(size, mood)`、`botSVG(size, mood)`，移植进技能的吉祥物模块后补眨眼、走路、弹跳等动作；不要另画新形象 |
| 旁白 | 中文 | **英文**，晓辰音色；`script.json` 的 `say` 写英文读法（数字、缩写写成读出来的样子，如 “E R C eighty-oh-four”），`text` 写英文字幕 |
| 字幕 | 烧进画面的中文 | 画面里烧英文字幕；另出 `.en.vtt`、`.zh.vtt` 两份 WebVTT，中文按意思翻译 |
| 时长和结构 | 约 5 分钟，五步 + 台阶回顾 | 每集约 120 秒（个别 150–180 秒，见设计文档 §3），按设计文档 §2.3 的六段：小 402 的傻问题 → 一句话 + 比喻 → 怎么运作 → 离谱真数据 → 城里实拍 → 下课小测验 |
| 结尾 | 台阶卡片 | 下课铃 + 一道小测验；答案放进下一集开头 3 秒 |
| 小 402 | — | 不配音，只用气泡字幕和“哔哔”音效 |
| 封面与推广 | B站 16:10 / 4:3、X 配图 | 必做：网站用的 16:9 封面图，全系列统一模板（两个角色 + 本集主题 + 作者署名）。B站、X 的封面和文案按需再做 |

技能里其余做法照用：逐帧渲染、旁白说到哪个词元素就在那一刻入场、场景之间淡出不硬切、抽帧九宫格检查、混音到 -16 LUFS、不写花费和耗时、口语化不要 AI 腔。

## 4. 每集的制作流程

1. **核实**：把设计文档这一集的“制作前核实”逐条对照 Circle、Arc 官方文档确认，确认结果写回设计文档。
2. **写稿**：英文口播稿 + 中文字幕稿，放在 `docs/video/epNN-<短名>-script.md`。设计文档里这一集的“必讲要点”要逐条出现，只能加不能删；每个数字都要带实测日期。
3. **给作者过目**，点头后再往下做。
4. **配音、回听核对**：回听要用英文识别。
5. **画面**：按第 3 节的风格做场景；城里实拍那一段，在生产站 https://arc-football.vercel.app 录对应场所 10–15 秒的真实画面。不夜城上线前，生产站只有球场，先用本分支的本地构建录（`video/night-school/tools/record-city.mjs`，读的同样是主网实时数据）。
6. **抽帧检查**：元素重叠、角色压字幕、文字溢出、场景开头空白超过 1.5 秒。
7. **渲染、混音**：出 4K60 母版和网站版。
8. **自查**（见第 6 节）。

## 5. 工程目录和交付文件

- **工程**：在仓库里建 `video/night-school/`，16 集共用一套引擎和角色，每集一个子目录放 `script.json` 和场景。只提交代码和文档。
- **不进 git**：配音、素材、渲染结果（`video/**/assets/`、`video/**/out/`），已写进 `.gitignore`。
- **每集交付 4 个文件**，放在制作电脑的 `video/night-school/out/web/`，等网站接入时再上传到对象存储：

| 文件 | 规格 |
|---|---|
| `epNN-<短名>.mp4` | 1080p、H.264、`-movflags +faststart`，每集控制在几十 MB 以内 |
| `epNN-<短名>.en.vtt` | 英文字幕 |
| `epNN-<短名>.zh.vtt` | 中文字幕 |
| `epNN-<短名>.jpg` | 16:9 封面 |

4K60 母版只留在制作电脑。

**16 集的短名**（统一用这个，网站接入时按它对应场所）：

| 集 | 短名 | 集 | 短名 |
|---|---|---|---|
| 01 | `ep01-arc-basics` | 09 | `ep09-dex` |
| 02 | `ep02-transaction` | 10 | `ep10-approve` |
| 03 | `ep03-usdc-mint-burn` | 11 | `ep11-smart-accounts` |
| 04 | `ep04-cctp` | 12 | `ep12-lending` |
| 05 | `ep05-gateway` | 13 | `ep13-token-launch` |
| 06 | `ep06-x402` | 14 | `ep14-contracts` |
| 07 | `ep07-erc8004` | 15 | `ep15-assets-nft` |
| 08 | `ep08-stablefx` | 16 | `ep16-card-payments` |

## 5.1 工程说明

命令、这台电脑的环境、全系列固定的实体颜色和配音读法，见 `video/night-school/README.md`。

## 6. 每集交付前自查

- [ ] 设计文档里这一集的必讲要点全部讲到
- [ ] “制作前核实”已对照官方文档确认
- [ ] 每个数字都带日期，没有说错链上事实，没有投资建议
- [ ] 时长符合设计文档 §3；超出 180 秒先和作者商量
- [ ] U 老师、小 402 形象和 `chars.js` 一致，没有出现 Circle、Arc 的官方标志
- [ ] 左下角有“Unofficial explainer · 非官方科普”
- [ ] 英文字幕烧在画面里，`.en.vtt`、`.zh.vtt` 两份字幕时间轴和成片对齐
- [ ] 结尾有下课小测验；从第 2 集起，开头有上一集的答案
- [ ] 4 个交付文件命名正确

## 7. 下课以后 · After Class

- 作者个人原创的连载短剧，规则见设计文档 §9，不受本说明第 3–6 节的结构和时长约束。
- 角色、画面底子和配音可以沿用夜校的，方便观众认出是同一个世界。
- 交付文件命名为 `ac01-<短名>`，其余规格和第 5 节相同。

## 8. 之后：网站接入

16 集陆续做好以后，回到网站这边写 OpenSpec 提案：新建放映厅场所（分“Arc 夜校”“下课以后”两栏），在各场所介绍里嵌入对应的那一集，并选定对象存储（Vercel Blob 或 Cloudflare R2，开工时核实免费额度）。
