## Context
- 游戏厅：`src/venue/arcade/`。catalog 每项有 `id, group('game'|'fortune'), name, kind, pitch, wallet, author, url?, screen`（polish-review-round2 之后）。
- 邮局数据：`src/venue/post/filters.js`（POST_FILTER、POST_TOPICS）、`rules.js`（parsePost、币种和类型归类）、`config.js`（回填预算）；`src/venue/backfill.js`、`live-query.js` 是共用件。
- 会话内的场所统计缓存：polish-review-round2 的 1.1 已经实现，《分拣邮差》可以复用邮局已回填的信件。
- 邮局美术：`src/venue/post/hall.js`（分拣台、邮袋、盖章机）、`letter.js`（信件和邮戳的 Canvas 纹理）。

## Decisions

### D1 小游戏宿主契约（链上节拍也按这个接口开发）

> 12-07 更新：add-arcade-niuma 已先实现宿主的最小版（`src/minigames/host.js`：全屏弹层、暂停和恢复渲染、顶栏返回、`embed` 同源 iframe）。本变更在它的基础上**扩展** `inline` 模块挂载（mount/dispose、ctx、Esc 层级、令牌桶、会话最高分），不要另起一套。
```js
// src/minigames/host.js
export function openMiniGame(entry, { lang, net, bus, place, onExit }) // 返回退出函数；inline 按需加载
// 游戏模块需导出：
export function meta() { return { id, name: { zh, en } } }
export async function mount(container, ctx) { return { dispose(), debug() } }
// ctx：{ lang, t, muted(), onMute(fn), net, bus, signal, budget, exit(),
//   setScore(n), readVenueRecent(id), score: { best(), submit(n) } }
```
- 弹层是全屏 `<dialog class="minigame">`，内含游戏 canvas 和顶栏（游戏名、分数、← 回到游戏厅、静音）。
- 打开时调用 `place.pauseRendering()`，退出时先中止信号、再释放模块与移除弹层，随后恢复渲染并通知 `onExit`。不触发场所离场逻辑，保留统计和回填。动态导入或挂载失败时同样退出，通过 `onExit(message)` 在游戏厅 HUD 显示当前语言的临时提示。
- `ctx.signal` 在退出时 abort，游戏里的计时器、请求、音频节点都要挂在它上面。
- `ctx.budget` 是网络令牌桶（复用 `src/city/budget.js` 的 getNetworkBucket），游戏的所有 RPC 都经过它。
- `muted()` 读取全局 BGM 和音效开关，`onMute(fn)` 订阅同一开关并返回取消订阅函数。页内游戏退出时自动取消订阅。
- `setScore(n)` 更新宿主顶栏分数。`score.best()` 读取当前游戏的页面会话最高分，`score.submit(n)` 只接受更高的有效成绩并返回最高分。最高分存于内存 Map。
- `readVenueRecent(id)` 读取当前网络指定场所的会话快照。游戏在进入界面前裁剪数据至币种、类型、金额档位及玩法所需字段。
- `__debug.minigame()` 关闭时为 `{ open: false, id: null }`，挂载完成时为 `{ open: true, id, ...mounted.debug() }`。分拣邮差返回 `render: { calls, triangles }`、`requests`、`bytes` 和 `state`。
- 游戏在 window 捕获阶段消费用于关闭暂停菜单的 Esc。其余 Esc 由 dialog 消费，原生 cancel 也走同一退出流程。下一次弹层外的 Esc 才交由场所处理。

### D2 玩法
- **画面**：
  - 固定机位以 35°–50° 的斜俯视角呈现分拣台，滚筒、侧栏和随皮带速度滚动的纹理表现传送带的纵深；
  - 前景是传送带，信件从左往右滑；
  - 后方 5 个邮袋：EUR、USD、GBP、SGD、其他，与邮局一致；
  - 选中的邮袋高亮，地面有指示光，袋口上方显示光标。五个邮袋各有覆盖袋身的透明按钮，保留键盘焦点和无障碍名称。
- **操作**：
  - ← → / A D 切换邮袋，空格或回车投递；
  - 鼠标直接点邮袋也可以投递当前那封信。
- **节奏**：
  - 初始每 1.4 秒一封，连对 5 封提速 8%，下限 0.55 秒；
  - 一封信走到传送带尽头还没投递就算漏投。
- **计分**：
  - 分对 +100 × 连击倍数（每 5 连击 +1，上限 ×5）；分错扣一条命并重置连击；漏投同样处理；
  - 3 条命，或 90 秒到时结束；
  - 实时的金色信件分对得双倍分。
- **反馈**：
  - 投递有抛物线飞行、落袋时邮袋鼓起和粒子；
  - 连击有数字弹出和轻微屏幕震动（可在设置里关闭）；
  - 盖章声、落袋声、错误蜂鸣都用 WebAudio 合成。
- **读数与反馈**：底部读数与传送带上最靠右的待投信件同步，投递途中的信件与待投信件在画面中清楚区分。暂停和结算卡打开时隐藏反馈浮层，分数由宿主顶栏和结算卡展示。
- **结算卡**：分数、最高连击、分对的币种分布，以及一句数据说明“本局信件来自 Arc 主网最近 N 分钟的真实刷卡记录（M 封）”。信件起止时间在同一本地日期时只显示一次日期。

#### 新手引导

- 页面会话第一次开始前显示中英三步说明卡，读取信件期间禁用开始按钮；就绪后可点击、按回车或空格开始。再来一局直接开始。暂停菜单可重看说明并继续当前局，下一局重新练习。
- 首次开局和重看说明后的下一局先发三封练习信。回放为空时等待真实来信，连续 90 秒无信则允许重试。皮带速度减半、出信间隔加倍，每封投递或掉落后推进一次练习。练习不扣命、不计分，第三封处理完从 90 秒开始正式计时。
- 当前待投信以金白光圈和「下一封」标签标出。底部突出目标邮袋，按相对位置提示方向，选对时提示空格投递。练习中在目标袋上显示箭头和高亮，结束时提示「开始计分！」。
- 正式分对显示得分（金色信注明双倍），错投说明实际币种和误投邮袋，漏投说明掉落币种和扣命。练习漏投只提示掉落。

### D3 数据（隐私规则与邮局一致）
- **开局**：
  - 连续读取的会话缓存覆盖起点至少早于开局 10 分钟，且末次读取距开局不超过 3 分钟时复用邮局信件。缓存过期或覆盖不足时按邮局的回填预算读取（≤4 次请求、≤120 KB）；
  - 回放总是按完整轮次循环。结算只在实际上发出重复信件时说明循环，并区分不足 30 封与用完 30 封以上真实信件两种情况；
  - 回放按游戏节奏重新排时间，每封信保留真实的币种和类型。
- **局中**：缓存命中且城市链头已推进时，开局立即从缓存游标后启动第一轮实时查询，后续分轮追上链头。每 12 秒最多 1 次 liveQuery，每次最多 36 KB。新信插队成为金色信件。
- **隐私**：只用币种、类型和金额档位；界面不显示地址、哈希和精确金额。

### D4 画质与性能
- 复用邮局资产的 three.js 场景：暖色台灯、灯下光池和柔和阴影，盖章机、信件托盘和后墙分拣格架，纸张纹理、邮戳 Canvas 纹理（每封信重绘前复位变换）。
- 高档 ≤180 次绘制、≤18 万三角面，60 fps；画质跟随全局档位。
- 弹层期间城市不渲染，退出后释放所有几何体、纹理和音频节点。

### D5 文案
- 名称：中文“分拣邮差”，英文 "Mail Sorter"；
- 类型：中文“反应小游戏”，英文 "Reflex game"；
- 一句话：中文“世界各地的真实刷卡信件涌进邮局，在它们掉下传送带前分进对应币种的邮袋。”，英文 "Real card payments from around the world pour in — sort each letter into the right currency bag before it falls off the belt."；
- 钱包：中文“不需要钱包”，英文 "No wallet needed"。
