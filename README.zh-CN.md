<div align="center">

# Night City · built on Arc

**把 Arc 链上实时发生的 USDC 转账，演成一座以足球场为中心的 3D 不夜城。**

### [▶ 在线观看：nightcity.captain-dock.xyz](https://nightcity.captain-dock.xyz/?lang=zh)

[English](README.md) · **中文**

<img src="docs/screenshots/01-match.jpg" alt="比赛画面" width="100%" />

</div>

| 详情卡 | 查地址：传球网络图 |
|---|---|
| <img src="docs/screenshots/02-detail-card.jpg" alt="详情卡" /> | <img src="docs/screenshots/03-pass-network.jpg" alt="传球网络图" /> |

*截图均来自线上版本与 Arc 主网真实数据（2026-11-25），没有注入任何构造的转账。*

---

- 首次访问总览时会显示**新手引导**，之后可点品牌卡上的 **?** 再打开。
- 在电脑上点**漫游**，用 **W/A/S/D** 驾驶、**Shift** 加速、**空格** 起飞、**R** 翻滚、**H** 鸣笛。按 **N** 穿梭到下一站，按 **G** 开关**追光**，沿光柱寻找交易故事。
- 在城市按 **T** 打开**时光机**，回放最近一小时内的链上活动。
- **情绪天气**随链上活跃度变化，点品牌卡上的天气标签可开关效果。

进入中央球场后，实时转账会演成一场持续进行的 3D 足球赛：

- **场上**：每 6 秒读一次链上数据，挑金额最大的 6 笔上场，演成传球、抢断、射门、界外球、出界。
- **看台**：这一轮读到的其余每一笔转账，都会让看台上的一个座位亮起来。点闪光就能看这笔转账的详情。
- **LED 环屏**：场边滚动播放实时转账，进球时整圈变成进球队的颜色。
- **详情卡**：显示完整 6 位小数的金额、区块、From/To（可复制）、"为什么是这个动作"的映射说明，以及按需读取的网络手续费，并附区块浏览器链接。

> **个人实验，非 Arc / Circle 官方作品。** 只读公开链上数据：公共 RPC + 经本站后端代理的 Alchemy 只读查询；不连钱包、不签名、不发交易、不存链上数据；密钥只在服务端环境变量。不做竞猜、下注、奖池，不使用任何真实球队、球员、联赛的名字或标志。Arc 是 Circle Internet Group, Inc. 及/或其关联公司的商标。

## 规则

| 链上 | 场上 |
|---|---|
| 地址末位十六进制为奇数 / 偶数 | 青队 / 橙队 |
| 地址倒数第 2–7 位 % 11 | 4-3-3 阵型中的位置（0 号为门将） |
| 同队地址之间转账 | 传球 |
| 转给对方队的地址 | 抢断 |
| 金额打破最近 40 笔上场转账的最高值（至少攒满 12 笔） | 射门；哈希末位 0–4 进球，否则扑出 |
| 从零地址转出（铸造） | 界外球 |
| 转到零地址（销毁） | 出界 |

- 一场等于真实 5 分钟，对应比赛 90 分钟；终场 6 秒后开下一场。进球后由失球方在中圈开球。
- 两队强弱完全取决于当时谁在转账，短时间内可能一边倒。这是链上的真实情况。

## 数据

- 主网 RPC `https://rpc.mainnet.arc.io`（默认）；测试网 RPC `https://rpc.testnet.arc.io`（网址加 `?net=testnet`）。
- 比赛仍只读 USDC ERC-20 合约 `0x3600…0000` 的 Transfer 事件（6 位小数）。查地址的 RPC 后备与空档补齐读 `0xffff…fffe`（18 位小数，换算为 6 位），同时覆盖 ERC-20 与原生 USDC 转账。
- 数据量很小：每 6 秒 2 个请求（区块高度 + 最近至多 30 个区块的日志），轮询不会重叠，单个请求 8 秒超时。只有打开详情卡时才多查一次收据，用来算手续费：gasUsed × effectiveGasPrice，以原生 USDC 计价。
- 底部统计（最近 10 分钟流转金额、笔数、实测出块时间）全部用已读到的数据计算，不额外发请求。
- 查地址在用户发起后**边查边画**：优先通过本站 `/api/transfers` 交替读取 Alchemy 转出/转入页，两方向首页返回后即出图；前 20 页自动读取，之后确认继续使用共享额度，单次最多 200 页。两方向读完显示“已读到最早的一笔转账”。进度区显示数据源及今日共享额度剩余百分比。
- 索引未配置、不可用、额度耗尽或达到页数上限时降级到公共 RPC。中途降级保留结果，按各方向边界选择最浅区块（含）续扫，通过 xkey 多重集合排除已覆盖记录。RPC 用历史 nonce / 余额二分定位首次活动；该判断不保证覆盖曾收款后又被合约清空余额的少见地址，完成后可继续扫到创世区块。
- 面板打开时接收比赛轮询结果，按交易哈希、发送方、接收方和 6 位精度整数金额组成的 xkey 去重，零额外请求追加并高亮 3 秒。轮询空档超过 30 个区块时，额外用系统日志的两方向查询补齐；近期去重集合按区块淘汰，最多 5,000 项。
- 地址扫描没有段数或转账笔数上限，汇总覆盖已扫描的全部转账；内存保留对手方累计值、有限图谱样本，以及最多最近 50,000 笔精简明细。超出时丢弃最旧明细并提示，汇总仍覆盖全部已读转账。图、汇总与明细约每 1.5 秒更新一次，日期优先取日志的真实时间，缺失时估算并标“约”。比赛的日常轮询照常运行。
- **数据量与公共 RPC 限速**：完整扫描可能需要几百至几千次请求，活跃地址可能下载数百 MB 甚至 GB。首次活动定位后，预计剩余下载超过 **50 MB** 或耗时超过 **10 分钟**时，先显示估算并等待点击“继续扫描”。估算随已扫段的平均字节数和耗时更新，并非承诺。请求严格串行，遇限流自动退避；持续繁忙时暂停，用户可稍后继续。

## 操作

- 点右侧动作列表、看台闪光或球：打开详情卡，镜头会聚焦到相关球员；按 Esc 关闭。
- **查地址**：点右上角放大镜，或按 **/**，输入任意 Arc 地址；网址加 `?addr=0x…` 可以直接打开，方便分享。详情卡里 From/To 旁的"图谱"按钮也能打开。
  - 立即显示这个地址属于哪队、在 4-3-3 里踢哪个位置（不用请求链上）。
  - 先显示索引往来并逐页读取完整历史，索引不可用时自动用 RPC 追溯；进度区显示已扫日期和区块、转账笔数、请求数、下载量及预计剩余时间。汇总包含全部已扫数据的转出/转入、对手方、传球和抢断，本页上场记录照常保留。
  - 随时可**暂停、继续或停止**。关闭面板、切到后台或进入 TV 模式会自动暂停，回来时只恢复自动暂停的扫描，手动暂停保持不动。同一页面内保留最近 5 个地址的断点，重新打开同一地址会先补新增区块，再继续旧段；刷新页面会清空。
  - **传球网络图**：以这个地址为中心，画出和它有往来的地址。节点按队上色，同队连线是传球（实线），跨队是抢断（虚线），线越粗金额越大，零地址是灰色的"场外"。默认是知识图谱式的力导向布局；点"球场"，节点会跑到各自在 4-3-3 里的位置。点节点可以“只看与它的转账”筛选明细，也可“展开近期”邻居（只查最近一段，优先使用扫描队列），或“以它为中心”查询并保留原地址断点。点边可筛选两端转账，并逐笔打开详情；非中心边的方向以所选边的发送端为参照。展开结果会随渐进重绘保留。最多 80 个节点，超出的合并成"其他 N 个地址"。
  - **明细表**：默认按区块时间从新到旧，每页 50 笔；可切换时间/金额排序、按转出/转入/自转筛选，对手方标签可清除。刷新尽量保持当前页和滚动位置，筛选、排序、翻页均在本地进行。
  - **关系时间轴**：网络图下方的活动分布条和区块滑块可查看截至某个时刻的关系，图谱与球场两种布局都保留全量图的位置。支持回到开头、播放/暂停、1× / 2× / 4× 和跳到最新；1× 整段约 20 秒，到最新自动停止，后台、关闭面板或 TV 模式会暂停。滑块在最新位置时跟随新到的数据，时间统一标“约”。
  - **时间轴跟随与分享**：停在历史时刻时，明细及 CSV 默认只包含截止区块之前的转账；可点“取消跟随”单独查看全部明细。拖动结束或暂停后网址写入 `at=<区块号>`，例如 `?addr=0x…&at=123456&view=full`，打开后等已读数据覆盖该区块再定位；早于保留范围时定位最旧区块并提示。跟随最新时删除 `at`。时间轴最多覆盖最近 50,000 笔保留明细，超过会提示，汇总仍覆盖全部已读数据，操作不会增加查询请求。
  - **逐笔详情与 CSV**：点击整行或用 Enter / Space 打开详情卡，显示完整六位金额、类型、方向、动作、原因与约估时间；查地址来源不移动比赛镜头。导出当前筛选的全部页，CSV 为 UTF-8 带 BOM，中文表头可在中文界面导出，文件名为 `arc-address-<前6后4>-<YYYYMMDD>.csv`。日志缺少类型信息时显示“暂不可用”，不为补充类型增加请求。
  - **展开视图**：宽度大于 640px 时可点“展开视图”，左侧网络图占满可用高度，右侧独立滚动；支持 `?addr=0x…&view=full` 深链。手机使用两行明细卡片，无展开按钮。Esc 一次处理一层：战报 → 详情卡 → 收起展开视图 → 关闭面板；关闭时清除 `addr` 和 `view`，保留其他参数。
  - 关系只反映 USDC 转账，不代表身份关联；不显示任何身份标签。
- **终场战报**：每场终场时自动生成，提示条保留约 15 秒，也可点工具栏战报图标打开。包含终场比分、传球与控球率等统计、进球列表、最活跃地址和号位传球网络图；只使用本场已上场的数据，零新增 RPC 请求。最近 3 场只保存在内存里，刷新即清空；终场哨后落地的进球会同步更新。
  - 可下载 1200×675 PNG；浏览器支持时可复制图片或调用系统文件分享。发到 X 会带上场次、比分、上场笔数和无查询参数的页面网址，图片需下载后自行附上。
  - 图片自带页面网址和“个人实验，非 Arc / Circle 官方作品，只读公开链上数据”声明；中英切换会重画当前场次。TV 模式隐藏入口和弹窗，照常保留快照。
- **T** 或右上角 TV 按钮：进入 TV 模式，只保留比分牌、LED 和声明，适合录屏。网址加 `?tv` 可直接进入。
- 手机竖屏可用：动作列表收在"动作"按钮里，详情卡从底部弹出。
- **语言**：右上角语言按钮在英文（默认）和中文之间切换，不会刷新页面或重置比赛；网址加 `?lang=zh` 直接打开中文。
- **声音**：默认开启。浏览器允许时打开页面就出声；被浏览器拦截时，比分牌下方会提示"点击任意位置开启声音"，点一下就有声。右上角喇叭按钮开关全部声音，音符按钮只开关背景音乐，选择会记在本机。
  - 比赛和看台音效由 WebAudio 现场合成。观众底噪会随比赛起伏，另有踢球声、射门呼啸、进球欢呼和号角、扑出时的叹息、开球和终场哨，外加体育场混响。
  - 背景音乐是三首球场经典助威曲，随机起播、循环播放，底部显示曲名，点曲名切下一首。这三首都是公有领域录音，可以公开部署：

    | 文件 | 曲目 | 演奏 | 来源 |
    |---|---|---|---|
    | `public/audio/battle-hymn-glory-glory.mp3` | Glory Glory（Battle Hymn of the Republic，William Steffe） | U.S. Air Forces in Europe Band | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:%22The_Battle_Hymn_of_the_Republic%22_US_Air_Force_Band.ogg) |
    | `public/audio/aida-triumphal-march.mp3` | Triumphal March from Aida（Verdi），截取 2:20 起的高潮段 | U.S. Marine Band | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Triumphal_March_from_Aida.ogg) |
    | `public/audio/when-the-saints.mp3` | When the Saints Go Marching In（传统曲） | U.S. Air Force Band of the West, Gateway Brass | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:When_the_Saints_Go_Marching_In_-_Gateway_Brass_-_United_States_Air_Force_Band_of_the_West.mp3) |

    以上录音都是美国联邦政府作品，属于公有领域。已经截取片段、统一响度到 -15 LUFS，转成 128kbps MP3。如果这些文件都加载不出来，会改用原创的合成音乐（132 BPM）。
  - 节日季城市歌单在 `public/audio/xmas/`，共 12 首，均来自 Wikimedia Commons，并已统一响度到 -16 LUFS、转成 128 kbps 立体声 MP3。美国空军、陆军和海军乐团的 10 首录音是美国联邦政府作品，属于公有领域。另两首《We Wish You a Merry Christmas》和《Up on a Housetop》由 Kevin MacLeod (incompetech.com) 演奏，采用 CC BY 3.0 许可。[许可条款](https://creativecommons.org/licenses/by/3.0/) · [逐曲演奏者和来源页](src/season/xmas/audio/recordings.js)

    常规顺序为《Jingle Bells》《Deck the Halls》《We Wish You a Merry Christmas》《O Christmas Tree》《Up on a Housetop》《Celebration of Carols》《Carol of the Bells》《A Christmas Overture》《Here We Come A-wassailing》《Good King Wenceslas》《Pat-a-pan》。跨年优先播放《Auld Lang Syne》。
  - 想换成自己有授权的音乐：把文件放到 `public/audio/bgm.mp3`，开声后会优先循环播放这个文件。
- **看台拼图（Tifo）**：远端看台由上千张卡片拼出蓝底的"USDC"、硬币图标、ARC 和 LIVE 字样，两端球门后的看台拼出两队队色条纹。开场、进球后、新一场开球时，球迷会从一侧到另一侧依次把卡片举起来，平时约每 150 秒举一次，每次约 20 秒。不一直举着，是因为拼图会挡住看台上的转账闪光。
- **站点配置 `public/site.json`**：四个可选项，留空表示不用，路径相对站点根目录。
  - `usdcLogo`：品牌区的 USDC 图标，替换内置的硬币。
  - `partnerLogo`：品牌区显示"USDC × 合作方"，远端拼图也会变成"USDC × 标识"，声明里自动加上无关联说明。
  - `tifo`：用一整张图片替换远端拼图，建议宽高比 8:1。
  - `bgm`：自备的背景音乐，优先于内置歌单。
  
  项目本身不附带任何球队标识文件。真实队徽等第三方标识请只在本地使用，公开部署前请确认自己有权使用。

## 开发

需要 Node.js 20.19+。

```bash
npm install
npm run dev        # http://127.0.0.1:8941
npm test           # 单元测试（规则、日志解析、格式化）
npm run e2e        # 打包后用真实 GPU 的 headless Chrome 跑主网/测试网、进球流程、手机布局，截图输出到 fbshots/
npm run build      # 输出 dist/（静态前端，相对路径；后端为 api/transfers.js）
```

本地在 `.env.local` 配置 `ALCHEMY_API_KEY`（不要使用 `VITE_` 前缀，不要提交或打印密钥），`npm run dev` 与 `npm run preview` 都挂载 `/api/transfers`。未配置时自动降级 RPC。部署到 Vercel 时，在项目服务端环境变量中配置同名 `ALCHEMY_API_KEY`，函数入口为 `api/transfers.js`；单独发布 `dist/` 不会包含后端。

更换上线域名时，在构建环境中设置 `VITE_SITE_URL` 为公开站点地址（如 `https://night-city.example`），然后重新构建。默认值是 `https://nightcity.captain-dock.xyz`，首页的 Open Graph 和 Twitter 标签用它生成 `/og-image.jpg` 的绝对地址。重拍时先构建并安装 Playwright Chromium，运行 `perl -e 'alarm shift; exec @ARGV' 300 node --max-old-space-size=4096 tools/og-image.mjs`，再构建一次将新图复制到 `dist/`。也可通过 `OG_IMAGE_BASE_URL` 指向已经运行的预览。

可用 `INDEX_DAILY_CALLS`（默认 7,000）和 `INDEX_IP_DAILY_CALLS`（默认 300）调整每日额度，UTC 日清零。计数保存在函数实例内存中，不是跨实例精确限额；不引入数据库。短期 CDN 缓存：首页 15 秒、游标页 300 秒。密钥仅在服务端使用；e2e 的构建检查仅用密钥做 `includes` 断言，不打印其内容。

网址加 `?capture` 会开启 `preserveDrawingBuffer` 并关闭自动降画质，方便截图和录屏。

## 录宣传视频

```bash
npm run record -- mainnet 30    # 或 testnet；输出到 media/arc-night-match-<网络>-30s.mp4
```

录制方式：用 headless Chrome（真实 GPU）打开 TV 模式，通过 CDP 以 60fps 截取画面，同时在页面里录下混音输出，最后用 ffmpeg 合成 1080p30 的 H.264/AAC MP4。镜头脚本是：前半段 TV 模式，拍拼图举起和比赛；之后切到完整界面，点开最新一笔转账的详情卡。画面全部来自实时链上数据，不注入任何构造的转账。

## 结构

```
src/
  config.js              网络、节奏、视觉常量
  bus.js                 事件总线（数据 → 比赛 → 渲染/界面 单向流动）
  chain/                 rpc（超时）、parse（校验/挑选/统计，纯函数）、feed（轮询）、receipt（按需手续费）
  match/                 rules（纯函数映射规则）、engine（队列、动作、比分、时钟、场次）
  render/                engine（后期处理链）、stadium、players（实例化关节人形）、ball（拖尾）、crowd-lights、camera、fx
  ui/                    hud、card、badge（标识位）、format、hud.css
  audio/sound.js         WebAudio 合成的声音与原创背景音乐
  i18n.js                中英字典（默认英文）
tests/                   单元测试 + e2e.mjs
tools/                   链上探测脚本（probe-*.mjs）
prototype/index.html     最初的单文件原型（对照用）
openspec/                规范与变更记录
```

渲染参考了 Mars Roadster 的做法：半精度渲染目标加 4 倍 MSAA，经过数值净化、泛光、ACES 色调映射，最后加暗角。环境贴图由程序生成。漫游按需加载车模和路面贴图，见[素材致谢](CREDITS.md)。22 名球员按身体部件做实例化渲染，整帧约 80 次绘制调用。连续 2 秒低于 40fps 会自动降低画质。

### 圣诞小屋字体来源

- 英文使用 [Alegreya](https://fontsource.org/fonts/alegreya)、[Alegreya SC](https://fontsource.org/fonts/alegreya-sc)、[IM Fell English](https://fontsource.org/fonts/im-fell-english) 和 [Kalam](https://fontsource.org/fonts/kalam)。字体来自 Fontsource 5.3.1，按使用场景保留拉丁字形并以 woff2 自托管。
- 中文使用[霞鹜文楷屏幕阅读版](https://github.com/lxgw/LxgwWenKai-Screen)。woff2 源自 [lxgw-wenkai-screen-webfont](https://github.com/chawyehsu/lxgw-wenkai-webfont) 1.7.0。常见字按小屋、书信、故事、贺卡与手作拆成独立切片，手写内容按所用字形请求其余切片。
- 字体均为 SIL OFL 1.1，授权文本附在 [小屋字体授权](public/licenses/xmas-house-fonts)。字体请求随进屋启用。
