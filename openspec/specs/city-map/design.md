## Context

- **现状**：
  - `src/main.js` 是一个整体启动脚本：模块加载时就创建引擎、球场、球员、数据流和界面，用一个 RAF 循环渲染球场。
  - `src/render/engine.js` 持有 renderer、composer（半精度 MSAA → Sanitize → 泛光 → Output → Grade），以及低帧率降级。
  - 第一期的城市总线 `src/city/bus.js` 已经上线，广播 `city:events` / `city:heat` / `city:status`，但没有界面订阅。
- **原型**：`prototype/city-concept/`（约 4,400 行，不打包，靠 importmap 加载）已经实现了 v8 可操控城市和造币厂室内样机：
  - 城市：`world/city/cbd/places/ships/macro/atmos/screens/web3/flows/stadium/kit`；
  - live 模式：`live.js`；
  - 双场景合成与碗口遮罩：`engine.js` 的 DualPass、`match-scene.js`；
  - 造币厂样机：`venue-*.js`。
  - 原型里的数字都是示意数据；球场直接挂载项目 `src/render/` 的真实模块。
- **用户已确认**：每个场所都做体育场精细度的完整 3D 室内；开发顺序是“地图外壳 + 骨架 → 造币厂 → 跨链桥 → …”；视觉以 v7/v8 为基准。主网测试只用小数据量。
- **约束**：
  - 只读公共 RPC，不存链上数据，不新增依赖；
  - 旧链接和球场体验不变；
  - 全站只有 1 个 WebGL 上下文；
  - codex 实现，Claude 验收。

## Goals / Non-Goals

**Goals:**
- 城市地图在正式站点可用（`?place=map`），并接上第一期总线的真实数据。
- 地图、球场、场所室内三类场景走同一个宿主，进出有过渡，没有泄漏。
- VenueKit 的接口和通用组件就位，第三期做造币厂时只需要写“规则 + 场景 + 报告主视觉”。
- 旧链接、球场、比赛规则、战报、地址查询零回归。

**Non-Goals:**
- 不做任何具体场所的玩法：造币厂、跨链桥等从第三期开始。
- 不改首页：`/` 仍是球场（设计文档 §6.2 方案 A）。切到地图是后续单独的变更。
- 不扩展 L0：跨链桥要用的 CCTP 和 Gateway 地址留到它那一期。
- 不做 §10.3 里的填充楼退台造型、造币厂外观招牌，留给场所各自那一期。
- 不做城市小地图按钮，用“前往”按钮和画面胶囊代替（与原型一致）。

## Decisions

### D1 目录划分：数据、世界、宿主、场所分开
```
src/city/     第一期城市总线（不动）
src/world/    3D 城市（从原型移植）：kit, world, city, cbd, places, ships, macro, atmos, screens, flows, city-stadium(外观), labels, controls(live), data(总线 → 视觉的映射)
src/place/    宿主与路由：host.js（场景契约、生命周期、RAF）、router.js（纯函数解析和序列化）、transition.js（飞行、双场景合成、碗口遮罩）
src/venue/    VenueKit：define.js, rules.js(契约 + replay), period.js, report-card.js, hud/(scoreboard, ticker, feed-list, detail-card), backfill.js, scene-kit.js, construction.js(施工中室内)
src/scenes/   stadium.js（从 main.js 抽出的球场场景）、city.js（地图场景）
src/main.js   启动入口：读取路由，创建宿主，挂载初始场景
```
*备选*：把原型原样拷进 `src/city/`。没采用，因为 `src/city/` 已经是数据总线；数据和渲染分开，场所只订阅数据，不碰轮询。

### D2 引擎单例 + 场景契约
- `src/render/engine.js` 改为 `getEngine()` 单例。
  - 后期链合并原型的 Grade：颗粒、对比、黑位、径向缩放、暗角。
  - 新增 DualPass，用于双场景合成和遮罩。
  - 提供 `setView(scene, camera)` 和 `setGrade(preset | lerp)`。
  - 球场的取值保持现状（曝光 0.82、泛光 0.65/0.55/0.82、对比 1.06、颗粒 0.018）。城市用原型的 `CITY_GRADE`。
- 场景契约：
  ```js
  {
    id, scene, camera,
    mount(ctx), suspend(), resume(), dispose(),
    update(dt, now),   // 激活时每帧调用
    tick(dt, now),     // 可选：挂起后以 4 Hz 调用，只跑 CPU 逻辑
    stats(),
  }
  ```
- 宿主只有 1 个 RAF 循环，激活场景每帧 `update` 并渲染。挂起的场景调用 `tick`，体育场用它让比赛按真实时钟继续推进。
- `HTMLCanvasElement.prototype.getContext('webgl2')` 在整个页面生命周期里只被调用 1 次，e2e 用 init script 计数。

### D3 路由：纯函数 + pushState
- `router.parse(search) → { place, legacy, params }`：
  - 没有 `place` 时等于 `stadium`；
  - 未知 id 回到 `map`，并给出 `notice: 'unknown-place'`。
- `router.serialize(state, search)`：只增删 `place`，保留其他参数。离开球场时删除 `addr`、`view`、`at`（与关闭地址面板时一致）。
- 场景切换写 `pushState`，`popstate` 触发反向切换。直接打开 `?place=map` 时，后退键离开站点（不伪造历史）。
- 测试网：没有对应合约的场所显示“测试网暂无”，地图上画成暗色剪影。

### D4 首页不变，球场加入口；Esc 只在“从城市进入”时返回城市
- 球场品牌区加“← 城市地图”按钮（i18n），点击后反向两段式出场，回到地图总览。
- Esc 顺序：战报 → 详情卡 → 收起展开视图 → 关闭地址面板 → 返回城市。最后这一层**只在本次会话是从地图进入球场时**生效。直接打开 `/` 时，Esc 的行为与现在一致，避免老用户误触离开。
- 城市分块（`import('./scenes/city.js')`）在以下时机预取，不在首屏下载：
  - 鼠标悬停入口按钮 300 ms；
  - 球场空闲 10 秒以后。

### D5 原型移植规则
- 只移植 live 模式需要的部分。静态出图的机位（aerial / hero / panorama / mobile）、`shoot.mjs` 钩子、`&vt` / `&rec` 录像接口，保留在原型目录，不进正式站。
- importmap 的 `three/addons/` 改为 Vite 的 `three/examples/jsm/` 导入。
- **示意数据清零**：原型里写死的数字（如 `INFO`、`hot`、`1,284 万`、`5 笔/分`）全部改由 `world/data.js` 从总线计算。暂时没有数据源的元素必须在界面上标“示意”：
  - 跨链桥车流；
  - 未开放场所的“第 N 期开放”。
- 场所状态改为 `live`（已开放）、`open-soon`（首批未开放，可进入施工中室内）、`planned`（第二、三批，只能悬停，看不了室内）。本期只有体育场和钟楼是 `live`。

### D6 总线数据 → 地图视觉（`world/data.js`，纯函数可测）
- **场所 ← kind**：
  | 场所 | 事件 |
  |---|---|
  | 体育场 | `usdc.transfer` |
  | 汇兑所 | `fx.settle`、`eurc.transfer` |
  | 造币厂 | `mint`、`burn` |
  | 售货机巷 | `x402` |
  | 灯塔 | `whale` |
  | 钟楼 | 出块 |
- **城区热度倍数**：城区内已接数据的场所 `heat.ratio` 取平均，没有数据的城区为 1。窗灯入住率 = `0.3 + 0.3 × clamp((ratio − 0.5) / 1.5, 0, 1)`，3 秒缓动。
- **招牌亮度**：按 `ratio` 分 5 档；超过 2 倍时呼吸闪烁；稀疏场所无事件时保持“值班灯”。
- **事件光点**：每个场所 300 ms 最多生成 1 个，全屏不超过 120 个。
- **光环队列**：FX 结算、≥100 万的巨鲸、进球会触发体育场上空的全息光环，全局 10 秒最多 1 次（TV 模式 6 秒）。
- **悬停卡与热点标签**：
  - 悬停卡显示真实数字，例如“铸造 2.3/分 · 销毁 2.9/分”“EURC/USDC 1.08236 · 4 分钟前”；
  - 热点标签同时最多 3 个，取相对热度前三。
- 跨场所光带只在同一笔交易内匹配，本期只画汇兑所 → 体育场（FX 结算）。

### D7 体育场进出：复用原型的两段式 + 碗口遮罩
- 进场：
  1. 飞到顶棚斜上方 190 米；
  2. 0–0.45 段只渲染城市；
  3. 0.45–1 段城市镜头和比赛镜头逐帧同位姿、同 FOV，DualPass 合成；
  4. 遮罩内 0.45–0.58 淡入，遮罩外 0.84–0.97 淡入；
  5. Grade 插值到球场取值。
- 出场把这个过程倒放。
- 城市加载完成后空闲预热：建好比赛相关资源、编译着色器、分配过渡渲染目标。目标是进场单帧最长 < 25 ms（1440×900）。
- 手机或低档不做双场景合成，改为黑场 200 ms 后淡入（§10.3）。
- 过渡期城市侧的渲染目标和遮罩用 0.5 倍分辨率。

### D8 挂起、恢复与显存
- 体育场挂起后：
  - 比赛引擎、轮询、看台计数照常推进；
  - 球员姿态等纯 CPU 逻辑降到 4 Hz；
  - 恢复时一帧对齐，不补播动画。
- 城市挂起后只更新热度，不渲染。
- 释放策略：
  - 桌面上两个场景常驻；
  - 移动端或 `deviceMemory ≤ 4`：离开 60 秒后 `dispose()`；
  - 任何设备离开 5 分钟后 `dispose()`；
  - 共享的渲染目标和后期链永不释放。
- 验收：进出 10 次后 `renderer.info.memory` 回到基线 ±5%，JS 堆不单调增长。

### D9 钟楼与脉搏条
- **心跳**：`feed:status` 的 head 变化时，钟楼表盘走一格，心跳徽标闪一次。`prefers-reduced-motion` 下只更新数字。
- **gasUsedRatio**：
  - 每 60 秒读 1 次 `eth_feeHistory(10, 'latest', [])`，经 `getNetworkBucket(net.key).acquire('ambient')`，优先级低于 L0 和 receipt，降级时首先停掉；
  - 取 10 个块的平均值：<50% 晴，50–80% 薄雾，>80% 浓雾；
  - 页面在后台时不读。
- **城市说明面板**（点钟楼打开）：数据源与合约地址、请求预算、“球场只看 ERC-20 USDC，原生 USDC 转账约是它的 2 倍”、免责声明、当前降级等级。
- **脉搏条**：
  - 10 分钟流转：来自现有窗口统计；
  - 全城事件：城市总线近 10 分钟计数；
  - 此刻最热：D6 的城区倍数；
  - 出块时间：`feed.status().blockTime`。

### D10 VenueKit 契约
- `defineVenue({ id, load: () => import(...), rules, period, backfill, hud })` 返回一个符合 D2 场景契约的工厂。室内场景按需加载（单场所分块目标 ≤60 KB gzip）。
- **规则 `rules`**：
  - 签名 `reduce(state, { events, now }) → { state, actions }`，必须是纯函数、确定性；
  - 每个 action 带 `ref: { tx, logIndex }` 和 `reason`（映射原因的数据，供详情卡展示）。
  - `replay(reducer, fixtures)` 给单测用，fixtures 来自 `tests/fixtures/city/`。
- **周期 `period`**：
  - `createPeriod({ lengthMs })` 按真实时钟对齐（整点、整 10 分钟），`roll(now)` 返回已结束周期的快照，零请求；
  - 快照保留最近 6 份。
- **报告卡**：
  - `drawVenueReport(canvas, { title, period, metrics[], hero(ctx, box), footer })`，尺寸 1200×675；
  - 复用 `src/ui/report-card.js` 的 `fitText`、版式和网址、声明区；
  - 分享和下载复用 `src/ui/report.js` 的弹窗。
- **HUD 组件**：scoreboard、ticker、feed-list、detail-card，全部用 `textContent` 和 `createElement`，链上数据不进 `innerHTML`。
  - 详情卡固定区块：字段表、映射原因、证据日志、交易链接、地址查询跳转。
- **回填**：
  - `backfill({ net, address, topics, minutes, maxBytes })` 按 2,000 块分段串行；
  - 经令牌桶（`'backfill'`，优先级低于 L0）；
  - 达到 `maxBytes` 就停，并返回 `{ logs, truncated }`；
  - 每个场所每页只做一次。
- **场景基础件**：
  - 室内调色预设（造币厂样机的 `VENUE_GRADE`）；
  - 灯光组合；
  - 人形角色：复用 `src/render/players.js` 的骨骼和姿态，换装参数化；
  - Canvas 招牌、发光精灵。
- **进入过渡**：飞到建筑前（城市内），推近，再用 DualPass 交叉淡入室内，共 1.7 秒（与造币厂样机一致）。返回时倒放。
- **施工中室内**：一个共用场景，参数是场所 id。内容：围挡、工作灯、施工牌（场所名、将展示的数据、预计开放的期次）、两名工人小人。本期首批场所（汇兑所、造币厂、跨链桥、灯塔、售货机巷）进入时都用它。

### D11 画质与降级
- 三档与城市共用，沿用“连续 2 秒低于 40 fps 降一档”。城市各档的楼宇数、车流、倒影、光点上限见设计文档 §7.4。
- **预算**（`__debug.place().render`）：
  - 高档：地图总览 ≤280 draw call、≤30 万三角面（原型实测 258 / 29.5 万）；
  - 低档：≤150、≤15 万；
  - 室内：≤280、≤30 万；
  - 过渡期允许短时超出，但单帧 ≤25 ms。
  - §10.3 的“高档 ≤15 万三角面”目标留给后续优化，本期不作为闸门。
- **2D 降级**：以下情况不加载 3D 城市，改用 SVG 场所列表（按城区分组，显示状态和真实数字），点体育场仍进 3D 球场：
  - `prefers-reduced-motion: reduce`；
  - 没有 WebGL2；
  - 降到最低档后仍连续 5 秒低于 30 fps；
  - `?lite`。

### D12 声音
- 地图底噪：城市夜风加远处车流低频，WebAudio 合成。地图和球场之间切换时交叉淡化 600 ms。
- 背景音乐只在球场播放。全局声音、音乐开关仍然有效。
- 不新增音频文件。

### D13 测试策略（主网只做小数据量）
- **单测**：router、host 生命周期（假场景）、data 映射、period、rules 契约和 replay、backfill（假 rpc、字节上限）、report-card 布局。
- **e2e 的地图和切换用例**：用现有的 emptyFeed 和 mock 路由，不打主网，覆盖以下内容：
  - 旧链接一致；
  - `?place=map` 能渲染；
  - 后退键返回；
  - 进出体育场 10 次无泄漏，只有 1 个上下文；
  - 进出施工中室内；
  - Esc 层级；
  - 2D 降级；
  - 手机竖屏截图。
- **主网段**：沿用 `E2E_LIGHT=1`，只在地图停留 30 秒，验证热度和悬停卡出现真实数字、`eth_feeHistory` 不超过 1 次。

## Risks / Trade-offs

- **拆 `main.js` 回归面大** → 先做“球场场景模块化 + 宿主”，不加城市，跑全量单测和 e2e 证明零回归，再接城市（任务按阶段拆）。
- **城市分块体积超预期**（原型约 3,600 行） → 设定 ≤60 KB gzip 闸门；超了先压缩数据表、去掉静态出图代码。
- **双场景过渡在低端机卡顿** → 低档改用黑场淡入；预热；过渡渲染目标 0.5 倍分辨率。
- **示意数字混进正式站** → D5 规定必须清零或标“示意”，验收时 grep 原型里的示意常量。
- **`eth_feeHistory` 增加请求** → 60 秒 1 次，走最低优先级，降级时先停；e2e 统计。
- **首页仍是球场，新用户不一定发现城市** → 入口按钮加脉搏条里的“此刻最热”引导。默认首页的切换留到场所数 ≥6 以后。
- **施工中室内显得空** → 施工牌写清这里将展示什么、第几期开放；只给首批场所用，第二、三批只允许悬停。

## Migration Plan

1. 阶段 A：引擎单例 + 宿主 + 路由 + 球场场景模块化。不显示任何城市入口，全量回归。
2. 阶段 B：移植城市 + 体育场进出 + 入口按钮 + 数据映射 + 钟楼和脉搏条。
3. 阶段 C：VenueKit + 施工中室内 + 2D 降级 + 声音 + i18n + 手机。
4. 阶段 D：e2e、预算、体积、主网轻量观察，写 notes.md。
- **回滚**：`config.js` 增加 `CITY_ENABLED`。关掉后入口按钮隐藏，`?place=` 一律按球场处理，等同于回到现状。
- **归档前提**：第一期 `add-city-bus` 先归档，`city-bus` 规范进入 `openspec/specs/`。

## Open Questions

- 默认首页何时切到地图：设计文档 §9 第 8 期的门槛是场所 ≥6 且 e2e 稳定 2 周，届时由用户决定。
- 施工中室内是否也给第二、三批场所用：本期只给首批用，避免全城都是工地。

## 城市体验打磨（polish-city-ux，2026-12-06）



### D1 城市广播的数据
- 订阅 `city:events` 的复合事件；用模板加事件字段生成文案，每种事件 1 个模板，中英各一套：
  - whale：灯塔；
  - mint、burn：造币厂；
  - bridge：跨链桥；
  - fx.settle：汇兑所；
  - x402：售货机巷；
  - vault：金库。
- 夜市、钥匙铺、金店、公寓楼的数字来自地图抽样（`mapSample` 的 publish），每次抽样最多生成 1 条，文案带“抽样”。
- 节流：
  - 同一场所 20 秒内最多 1 条，期间的新事件只更新这一条里的数字；
  - 队列最多 20 条，超出时丢最旧的；
  - 每条显示约 6 秒，滚入、滚出动画各约 300 ms；
  - 队列空时显示“城市安静中”。
- 链上文本 MUST NOT 进入 innerHTML。

### D2 标注避让
- 总览时显示 4 个城区名和全部场所名。每帧投影到屏幕后，按“体育场 > 已开放场所 > 规划中场所”的优先级做矩形碰撞：重叠时隐藏优先级低的，同级时隐藏离镜头远的。
- 名字的点击区域至少 28 px 高。

### D3 语言切换
- 复用现有的 i18n 订阅机制。城市 HUD、场所 HUD、Canvas 招牌和屏幕文字收到语言变化后重绘。
- 已生成的报告卡不重绘，下次打开时用新语言。

### D4 About
- 一个共用组件，地图、场所、体育场都能用。文案放在非首包分块。作者名写在文案常量里。

## 场所进出与介绍卡（streamline-place-entry，2026-12-06）



### D1 交互
- 选中状态下，再次点击同一个场所（建筑拾取或名字）就调用 `actions.enter(id)`。规划中的场所和钟楼不可进入，再点不做任何事。
- 两次点击之间如果镜头还在飞，第二次点击排队，飞行结束后进入，不丢失。
- 退出场所时，目标改为总览机位（不再是 focus 机位），地址栏写 `?place=map`（首页为地图时写成不带 place 的地址）。刚离开的场所的名字加 `.city-pin-recent` 类，脉动高亮 3 秒。
- 面板里的“← 返回总览”去掉，只保留品牌区的那个；Esc 行为不变（选中 → 总览）。

### D2 卡片模板
```
金融区 · 已开放            ← kicker（小号、灰色）
造币厂                    ← 标题
这是什么  USDC 和 EURC 被“印出来”或“收回去”的地方……
进去能看到  每铸造一笔，压印机压出一摞硬币；每销毁一笔，硬币投进熔炉。
[进入 →]   或再点一下建筑
```
- 标签列宽固定，左对齐；正文 14px，标签 12px 灰色；卡片宽 340px。
- 规划中：没有进入按钮，只显示“规划中，数据核实后开放”。
- 悬停卡：标题 + “这是什么”一句 + “此刻”，宽 280px。

### D3 文案
- 文案写在 `i18n-city-common.js` 的 `cityWhat_<id>`、`citySee_<id>` 中。
- 单测扫描所有 `cityWhat_*`、`citySee_*`，以及悬停卡实际渲染出的“此刻”文本，确认不含这些禁用词（不区分大小写）：
  - `tx`、`hash`、`0x`、`x402`、`gateway`、`cctp`、`permit2`、`entrypoint`、`erc-20`；
  - 形如 `#\d+ @` 的写法。
- 汇兑所的“此刻”写作“1 EURC ≈ 1.0803 USDC · 2 分钟前”；抽样场所写作“近 20 块 18 笔成交（抽样）”。

### D10 钟楼地图外观（暖金配色）
- 代码：`src/venue/clock/exterior.js`，经 `src/world/exteriors.js` 注册（旧 `places.js` `clock()` 已删除）；风格遵循 `src/world/look.js` F 方案。
- 结构与高度不变（最高点约 111.68 米，FRAME 机位不变）：深色石板塔身沿用逐节扭转，节间光缝改暖金；钟面深墨底、暖白刻度与读数、暖金主刻度和标签，外框金色描边。
- 塔基为四面台阶的大基台，四角暖金灯柱；广场深色铺面，两道暖金环线与 24 条低亮度暖白放射线，洗地灯暖白。
- 行为不变：`setHead(height, label, seconds, animate)` 只在区块推进时重画钟面画布；`update(time, { reduced })` 只移动洗地灯；点击打开城市说明，不进入室内。
