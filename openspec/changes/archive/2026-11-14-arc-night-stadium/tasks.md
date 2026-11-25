## 1. 工程搭建
- [x] 1.1 原型移到 `prototype/index.html`；初始化 Vite 工程，安装 three@0.180.0、vite、playwright
- [x] 1.2 建 `src/` 目录骨架、事件总线、`config.js`；`npm run dev/build/test` 可用

## 2. 链上数据层（chain-feed）
- [x] 2.1 `chain/parse.js`：日志校验与解析、挑选前 3 笔、10 分钟窗口统计（先写 `tests/parse.test.mjs`）
- [x] 2.2 `chain/rpc.js`：8 秒超时
- [x] 2.3 `chain/feed.js`：3 秒轮询、进行中锁、30 区块上限、队列上限 12、出块时间测量
- [x] 2.4 `chain/receipt.js`：按需读取手续费并缓存

## 3. 比赛引擎（match-engine）
- [x] 3.1 `match/rules.js`：seat、classify、射门门槛、映射原因文本（先写 `tests/rules.test.mjs`）
- [x] 3.2 `match/engine.js`：动作生命周期、庆祝和回中圈状态、扑出后门将持球、时钟、终场、新一场完整重置
- [x] 3.3 `window.__debug.state()` 包含规范要求的字段

## 4. 渲染（stadium-render）
- [x] 4.1 `render/engine.js`：后期处理链、PMREM 环境、按 `capture` 参数开启 preserveDrawingBuffer、低帧率降级
- [x] 4.2 `render/stadium.js`：草皮（条纹 + 法线）、球门和球网、灯塔和光晕、分层看台和顶棚、实例化人群、LED 环屏
- [x] 4.3 `render/players.js`：关节人形、号码、跑动、踢球、扑救、庆祝
- [x] 4.4 `render/ball.js`：球、拖尾、落点光环
- [x] 4.5 `render/camera.js`：转播跟随、聚焦、震动；`render/fx.js`：彩纸
- [x] 4.6 `render/crowd-lights.js`：400 槽位闪光、屏幕空间拾取

## 5. 转账展示（tx-presentation）
- [x] 5.1 `ui/hud.css`：磨砂玻璃风格、响应式（390px）
- [x] 5.2 `ui/hud.js`：比分牌、左侧统计、卡片式动作列表、底部统计条、横幅、跟随标签、TV 模式、合规声明；只在数值变化时更新 DOM
- [x] 5.3 `ui/card.js`：详情卡（金额、动作、区块、距今、From/To 复制、映射原因、手续费、链接）、Esc 关闭、镜头聚焦
- [x] 5.4 LED 环屏接入实时转账和进球队色

## 6. 验证
- [x] 6.1 `node --test tests/` 全部通过
- [x] 6.2 `tests/e2e.mjs`：主网和测试网各跑一次，截图，检查 `__debug` 状态、无页面错误、点击动作列表能打开详情卡并显示手续费、TV 模式、390×844 手机布局无横向滚动
- [x] 6.3 `vite build` 成功
- [x] 6.4 对照 spec 逐条核对；更新 README（中文）
