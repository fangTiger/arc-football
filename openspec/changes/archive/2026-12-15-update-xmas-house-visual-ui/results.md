# 圣诞小屋视觉改版 · 批次 2 验收

依据为[手作微缩客厅方案](../../../docs/plans/2026-12-16-xmas-house-visual-overhaul.md)第 5 节及第 7 节批次 2。以下截图均位于 `output/city-map-e2e/`，文件名前缀为 `xmas-house-v3-`。

## 逐项验收

| 检查项 | 画面和核对结果 |
|---|---|
| A · U1 账本清单 | 左上窄纸页有黄铜图钉、撕口、红色页边线和横格。已完成的条目有手绘圆圈、勾和铅笔删除线，当前条目使用茜红箭头。[客厅](../../../output/city-map-e2e/xmas-house-v3-room.png) · [已完成条目](../../../output/city-map-e2e/xmas-house-v3-eve-welcome.png) |
| B · U3 目标字幕 | 目标居中靠底部，有小星和字影。首到站点放大一次，更新时交替淡入淡出，绕灯用六颗圆点表示进度。午夜画面使用居中旁白。[客厅](../../../output/city-map-e2e/xmas-house-v3-room.png) · [绕灯](../../../output/city-map-e2e/xmas-house-v3-spiral.png) · [午夜](../../../output/city-map-e2e/xmas-house-v3-eve-midnight.png) |
| C · U3 站点调谐栏 | 六站点带刻度、快捷键和移动黄铜指针。原按钮和 `aria-pressed`、键盘导航保留。[客厅](../../../output/city-map-e2e/xmas-house-v3-room.png) |
| D · U2、U5、U6 工具卡 | 灯串、长袜材料、点心、礼物和音筒用纸签与样本选项；来历与袜名用有织纹和锁边的布标；撤树与回顾用印刷纸。保留每张卡的主要动作与次要链接，礼物样本为绳纹牛皮纸、深靛星点和燕麦条纹。[树](../../../output/city-map-e2e/xmas-house-v3-spiral.png) · [饰品布标](../../../output/city-map-e2e/xmas-house-v3-heirloom.png) · [壁炉菜单](../../../output/city-map-e2e/xmas-house-v3-morning-mantel.png) · [长袜](../../../output/city-map-e2e/xmas-house-v3-eve-stockings.png) · [点心](../../../output/city-map-e2e/xmas-house-v3-eve-treats.png) · [礼物](../../../output/city-map-e2e/xmas-house-v3-morning-presents.png) · [音筒](../../../output/city-map-e2e/xmas-house-v3-morning-music-box.png) |
| D · 各站点与输入 | 工具菜单随站点焦点布局，用细引线连接目标。手作台的年份球输入只留底线，三种字样在行内预览。竖屏继续通过两端挂钩和输入法流程。[全屋](../../../output/city-map-e2e/xmas-house-v3-room.png) · [树](../../../output/city-map-e2e/xmas-house-v3-tree.png) · [壁炉](../../../output/city-map-e2e/xmas-house-v3-hearth.png) · [书桌](../../../output/city-map-e2e/xmas-house-v3-desk.png) · [手作桌](../../../output/city-map-e2e/xmas-house-v3-craft.png) · [沙发](../../../output/city-map-e2e/xmas-house-v3-sofa.png) · [剪纸](../../../output/city-map-e2e/xmas-house-v3-eve-craft.png) · [年份球](../../../output/city-map-e2e/xmas-house-v3-eve-bauble.png) · [窄屏](../../../output/city-map-e2e/xmas-house-v3-eve-portrait.png) |
| E · 初次开箱 | 牛皮纸吊牌随纸箱投影定位，棉绳连回箱盖，轻摆可以关闭，点纸箱和吊牌进入原开箱流程。[客厅](../../../output/city-map-e2e/xmas-house-v3-room.png) · [中文客厅](../../../output/city-map-e2e/xmas-house-v3-room-zh.png) |
| F · U7 悬停展签 | 收音机曲名用暖纸展签，英语和中文分行。展签避开清单边缘，短暂停留后出现。礼盒名称也从常驻标记改成悬停或聚焦时显示。[收音机](../../../output/city-map-e2e/xmas-house-v3-radio.png) · [礼盒展签](../../../output/city-map-e2e/xmas-house-v3-morning-gift-label.png) |
| G · U8 系统按钮 | 右上采用城市色系的玻璃和系统字体，语言、收音机及帮助用有无障碍名称的图标。炉边闲置后控制自动隐去。[客厅](../../../output/city-map-e2e/xmas-house-v3-room.png) · [炉边](../../../output/city-map-e2e/xmas-house-v3-fireside.png) · [城市总览](../../../output/city-map-e2e/xmas-house-v3-city-overview.png) |
| H · 写信与回信 | 信笺有竖纹、纸边、铅笔基线和茜红雪花；回信有浮雕火漆、蓝黑墨水及靠右落款。纸面打开时沿用房间景深并降低背景曝光。[英文信笺](../../../output/city-map-e2e/xmas-house-v3-eve-letter.png) · [中文信笺](../../../output/city-map-e2e/xmas-house-v3-eve-letter-zh.png) · [英文回信](../../../output/city-map-e2e/xmas-house-v3-eve-reply-en.png) · [中文回信](../../../output/city-map-e2e/xmas-house-v3-eve-reply.png) |
| H · 书、贺卡、说明及回顾 | 故事双页有中缝、首字下沉及页脚页码；贺卡背面呈厚卡纸和邮戳；说明单用双线和大号步骤数字，回顾有 IM Fell 标题与小幅单色图形。[英文故事书](../../../output/city-map-e2e/xmas-house-v3-eve-story-en.png) · [中文故事书](../../../output/city-map-e2e/xmas-house-v3-eve-story.png) · [贺卡背面](../../../output/city-map-e2e/xmas-house-v3-morning-card-back.png) · [说明卡](../../../output/city-map-e2e/xmas-house-v3-instructions.png) · [撤树](../../../output/city-map-e2e/xmas-house-v3-morning-takedown.png) · [回顾](../../../output/city-map-e2e/xmas-house-v3-morning-recap.png) |
| U9 物件状态 | 栗子上的熟度文字改为辅助技术可读的名称，盘旁用三个色样表达熟度，练习和成绩移到锅外展签。挂钩只留金属端点，编辑笔在悬停或聚焦时出现。[练习锅](../../../output/city-map-e2e/xmas-house-v3-eve-chestnuts.png) · [六颗金栗子](../../../output/city-map-e2e/xmas-house-v3-eve-golden.png) · [炉架](../../../output/city-map-e2e/xmas-house-v3-eve-stockings.png) |
| U4、U10 双语版式 | 中文继承正体规则并使用文楷，双语曲名分别标记语言。英文用 Alegreya、Alegreya SC、IM Fell English 和 Kalam，数字与标签跟随所在纸面的字号与用途。[中文全景](../../../output/city-map-e2e/xmas-house-v3-room-zh.png) · [中文工具卡](../../../output/city-map-e2e/xmas-house-v3-spiral.png) |
| I · 动效 | 纸张进场和字幕以位移、旋转和透明度为主；指针只用变换，收音机波纹只用透明度。清单划线用 SVG 笔划动画。减少动态效果时关闭摇摆、拉焦过渡、修灯旋转和镜头呼吸，保留简短淡入。玻璃滤镜仅在独立的系统按钮和调谐栏上。 |

## 复看与调整

首轮截图暴露了展签压住清单、纸面后的工具卡干扰说明单、竖屏面料选择挤占名字区、撤树完成后出现的回顾纸面没有触发拉焦等问题。复拍前调整了展签的可用范围、说明单打开时的次级纸面、窄屏织物样本的排列和纸面拉焦的触发条件。清单和工具卡上的穿透区域也沿用真实按钮交互复测。

文楷原有频率切片在首次双语浏览时请求了 687,112 B 中文字形。重新按小屋、信件、故事、贺卡及手作文案分配常用字形后，首次双语浏览只命中小屋、贺卡和信件三个切片，共 197,720 B。原有切片用于覆盖常用字以外的手写内容。拉丁字重全部自托管，IM Fell English 的展示斜体保留标题所需的西文字母、数字及标点。

物件正面插画、栗子造型和 3D 礼盒实体包装继续使用批次 1 的内容。示例包装纸和拆纸时显示的界面纸条共用三种包装花纹，3D 包装贴图与其他物件插画由批次 3 处理。

## 体积与加载

以下以同一工具链构建比较。构建脚本和分块检查使用十进制 kB，GPU 内存使用 MiB。

| 项目 | 批次 1 基线 | 批次 2 实测 |
|---|---:|---:|
| 城市首包 JavaScript | 213,190 B gzip | 213,188 B gzip |
| 城市首包 JavaScript 与样式 | 221,747 B gzip | 221,745 B gzip |
| 地图静态 JavaScript | 435,156 B gzip | 435,121 B gzip |
| 节日季按需资源，单列小屋 | 131,895 B gzip | 131,880 B gzip |
| 小屋入口 JavaScript 与 CSS | 约 139.92 kB gzip | 180,941 B gzip，预算 185,000 B |
| 拉丁字体 | — | 176,360 B，8 个 woff2，预算 180,000 B |
| 文楷常用字和手写回退切片 | — | 5,419,404 B，102 个 woff2，按字形请求 |
| 首访浏览器字体，进屋后由英文切换中文 | — | 343,296 B，其中 197,720 B 为 3 个文楷切片 |

小屋 CSS 增量以 `unicode-range` 声明为主，独立的小屋分块预算包含这些声明。城市首屏样式产物的散列和批次 1 一致。城市首屏无字体请求，节日预取清单也不包含小屋字体与样式。地图和节日外景的微小体积变化来自构建依赖的散列变化。字体许可证随静态构建发布。

## 渲染性能

桌面视口为 1440×900，站点性能采样的像素比为 1.75。按相同机位对照批次 1。

| 站点 | 绘制调用 | 三角面 |
|---|---:|---:|
| 客厅 | 132 | 170,772 |
| 树 | 123 | 165,088 |
| 壁炉 | 97 | 150,360 |
| 书桌 | 54 | 126,068 |
| 手作桌 | 64 | 120,232 |
| 沙发 | 76 | 126,418 |

所有机位均低于 180 次绘制及 35 万三角面。材质与后期缓冲估算共约 53.6 MiB。景深 48 个有效 GPU 样本的中位耗时约 4.75 ms，程序纹理累计约 120.8 ms，最长一段约 6.1 ms。批次 1 已有的 1 ms 景深、48 MiB 内存及 6 ms 单段生成参考线仍会发出告警，保留原有渲染配置。

## 复验命令

- 小屋相关单测使用 `node --max-old-space-size=4096 --test --test-concurrency=1 --test-timeout=60000 tests/xmas-house-*.test.mjs`，外层限时 120 秒。
- 构建使用 `NODE_OPTIONS=--max-old-space-size=4096 npm run build`，外层限时 300 秒。随后执行 `node --max-old-space-size=4096 tools/check-bundle.mjs`，外层限时 120 秒。
- 端到端使用 `CITY_E2E_PORT=8962 CITY_E2E_FILTER='小屋|全城装束' node --max-old-space-size=4096 tests/e2e-city.mjs`，单轮限时 600 秒。城市装束用例提供小屋之外的对照。
- OpenSpec 使用 `openspec validate update-xmas-house-visual-ui --strict`。

## 回归结果

- 76 项小屋相关单测全部通过。JavaScript 语法检查、`git diff --check`、生产构建、分块检查和 OpenSpec 严格校验均通过。
- 20 项小屋端到端用例及 1 项城市装束对照通过。最后定向复测了字体、六站点和第十二夜三项，补验收树后隐藏开箱吊牌。礼盒仍验证两组原有寄件标签，由悬停展签读取。
- 63 张 `xmas-house-v3-*.png` 已逐张复看，含实际交互截图、补拍纸面及城市对照。端到端仅使用 8962 串行运行。
