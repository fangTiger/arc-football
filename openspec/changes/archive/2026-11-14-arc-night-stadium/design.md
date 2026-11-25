# 设计：Arc 夜场

## Context

原型是单个 HTML 文件，three 通过 CDN importmap 引入。本次变更会新增大量渲染和 UI 逻辑，代码量预计达到约 2000 行。视觉质感参考同作者的 Mars Roadster（`roadster-liftoff/src/game/engine.js`：半精度 MSAA 渲染目标、数值净化、UnrealBloom、OutputPass、暗角；UI 用磨砂玻璃面板）；转账展示参考 Finalight（每笔转账是一个可点击的光点，配详情卡、Latest 列表和底部统计条）。

约束：只读公开 RPC；数据量要小（每 3 秒 2 个请求）；不用外部模型和 HDR；不用任何真实球队元素；页面写明是个人实验。

## Goals / Non-Goals

**Goals**
- 每一笔读到的转账都可见、可点开（看台闪光），上场的转账有完整故事（动作、球员、拖尾、详情）。
- 画面质感达到 Roadster 的水平：后期处理、PBR 反射、泛光灯光。
- 修掉原型的全部已知缺陷，代码拆成职责清晰、可单独测试的模块。

**Non-Goals**
- 进球慢动作回放、录制视频、公开部署（留到以后的变更）。
- 外部 glTF 球员模型、骨骼动画。
- 钱包连接和任何写链操作。

## Decisions

### 1. 工程：Vite + npm three@0.180.0
和 Roadster 保持一致；three 锁在本地依赖，不再依赖 CDN；`vite build` 产出静态站，便于以后部署。备选方案是无构建的多文件 ES 模块，但它无法用 file:// 直接打开，同样需要服务器，而且拿不到依赖锁定，所以没有选。

### 2. 模块划分

```
src/
  main.js              启动：组装各模块，主循环
  config.js            网络、常量、可调参数
  chain/rpc.js         带超时的 JSON-RPC（AbortController）
  chain/parse.js       纯函数：日志校验与解析、挑选上场转账、10 分钟窗口统计
  chain/feed.js        轮询器：进行中锁、出块时间测量、事件分发
  chain/receipt.js     按需读取并缓存手续费
  match/rules.js       纯函数：seat()、classify()、射门门槛、映射原因文本
  match/engine.js      比赛状态机：队列、动作生命周期、比分、时钟、场次
  render/engine.js     渲染器与后期处理链
  render/stadium.js    球场、球门、灯塔、看台、人群、LED 环屏
  render/crowd-lights.js 看台闪光（实例化点精灵 + 拾取）
  render/players.js    程序化人形与动作状态机
  render/ball.js       球、拖尾、落点光环
  render/camera.js     转播镜头、聚焦、震动
  render/fx.js         彩纸
  ui/hud.js            比分牌、统计、动作列表、统计条、横幅、标签、TV 模式
  ui/card.js           详情卡
  ui/hud.css           磨砂玻璃风格样式与响应式
tests/
  rules.test.mjs       分队、站位、动作分类、射门门槛
  parse.test.mjs       日志校验、挑选、窗口统计
  e2e.mjs              playwright：主网实时运行，截图，读 __debug 状态，检查控制台错误和手机布局
```

模块之间通过一个很小的事件总线通信（`on`/`emit`）：
- `feed` 发出 `transfers`（全部合法转账）和 `picked`（上场转账）。
- `engine` 发出 `action:start`、`action:end`、`goal`、`match:reset`。
- 渲染层和 UI 只订阅这些事件，不反向修改比赛状态。

`rules.js` 和 `parse.js` 不依赖 three 和 DOM，可以直接用 `node --test` 测试。

### 3. 看台闪光不增加请求
`feed` 每次轮询本来就拿到窗口内的全部日志，只是原型丢掉了。现在把它们全部交给 `crowd-lights`。座位由交易哈希加日志序号做哈希来确定，所以同一笔转账总落在同一个座位。闪光用一个 400 槽位的环形缓冲区实现（`THREE.Points` + 自定义着色器，属性包括位置、颜色、出生时间、大小），由加法混合配合泛光形成光晕。拾取方式是把点投影到屏幕坐标，取离点击位置最近、且在 14px 半径内的点；400 个点的线性扫描开销可以忽略。

### 4. 手续费按需读取
Arc 的 gas 用原生 USDC 支付，手续费 = gasUsed × effectiveGasPrice ÷ 10^18（已用 `tools/probe-fee.mjs` 实测，主网约 0.003 USDC）。只在打开详情卡时请求一次，并按交易哈希缓存。

### 5. "距今时间"
不为每个区块额外请求时间戳。每笔转账记录被读到的本地时间 `seenAt`；详情卡显示"约 N 秒前被读到"，并用实测出块时间换算区块差作为参考。

### 6. 动作衔接
原型用 `setTimeout` 把球放回门将脚下，会和下一个动作冲突。改为由比赛状态机统一处理：进球后进入 `celebrate` 状态（约 3 秒，期间不取新动作），然后执行"回中圈"动作（球被动画送回中圈）；扑出后执行"门将持球"动作。所有球的位移都在动作动画中完成。

### 7. 渲染管线
沿用 Roadster 的做法：HalfFloat 渲染目标加 4 倍 MSAA；数值净化 pass 防止泛光把坏像素放大；UnrealBloom（强度约 0.6，阈值约 0.85，夜景比白天更依赖泛光）；OutputPass 负责 ACES 和 sRGB；最后是暗角 pass。环境贴图由 `PMREMGenerator.fromScene(new RoomEnvironment())` 生成，强度调低，让球衣和球门有反光。草皮的法线贴图用 canvas 生成的噪声，割草条纹画在颜色贴图里。灯塔只用发光灯头加光晕精灵：实测假体积光锥（加法混合的开口圆锥）在 Metal 真实 GPU 上会和泛光叠加成大片光束，所以弃用。

### 8. 程序化人形
每个球员是一个 Group：骨盆、躯干（胶囊体）、头、左右上臂和前臂、左右大腿和小腿（关节处有枢轴 Group）。动作用参数化函数驱动：
- `run(phase, speed)`：腿和手臂按正弦摆动。
- `kick(t)`：0.35 秒，踢球腿后摆再前踢。
- `dive(t, side)`：门将侧倒。
- `celebrate(t)`：跳起、双臂上举。

22 个球员共享几何体，材质按队和号码区分。号码贴图用 canvas 生成，按"队 × 号码"缓存，共 22 张小贴图。

### 9. DOM 更新
HUD 保存上一次写入的值，只在数值变化时改 `textContent`；动作列表只在新增动作时插入一个节点；所有来自链上的字符串都通过 `textContent` 写入，或先经过十六进制校验再拼进属性。

## Risks / Trade-offs

- **后期处理在弱 GPU 上偏重**：像素比上限 1.75；如果连续 2 秒帧率低于 40，自动关闭 MSAA，并把泛光降到半分辨率。
- **headless 测试用 SwiftShader，帧率很低**：e2e 只验证状态和截图，不验证帧率。
- **看台闪光太多会很吵**：上限 400 个，闪光衰减用指数曲线，小额转账更暗。
- **程序化人形不如真实模型**：用关节动作和泛光弥补，以后可以换成 glTF，接口保持在 `players.js` 内部。

## Migration Plan

保留原型 `index.html` 为 `prototype/index.html` 作对照；新入口为根目录的 `index.html`（Vite）。`tools/pitch-*.mjs` 改为测试 `vite preview` 的地址。

## Open Questions

无（工程结构和设计方向已由用户确认）。
