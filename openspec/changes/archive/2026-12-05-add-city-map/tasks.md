## 1. 阶段 A：引擎单例、场景宿主、路由（不出现任何城市入口）

- [x] 1.1 记录基线：`npm test`、`E2E_LIGHT=1 npm run e2e`、`npm run build` 的首包体积，写入 `log/`
- [x] 1.2 `src/render/engine.js` 改为 `getEngine()` 单例：合并原型的 Grade（颗粒、对比、黑位、径向缩放、暗角）和 DualPass，提供 `setView`、`setGrade`（预设与插值）、`stats()`；球场取值保持现状
- [x] 1.3 新增 `src/place/router.js`：纯函数 `parse` / `serialize`，处理 `place`、`focus` 和旧参数兼容规则，并写单测 `tests/place-router.test.mjs`
- [x] 1.4 新增 `src/place/host.js`：场景契约、单 RAF、激活和挂起（4 Hz `tick`）、释放策略（移动端 60 秒、全部 5 分钟）、`pushState` / `popstate`；单测用假场景覆盖生命周期和释放计时
- [x] 1.5 把 `src/main.js` 拆成 `src/scenes/stadium.js`（球场场景，实现契约，含 `tick` 让比赛继续推进）和启动入口；`__debug.state()`、`__debug.city()` 等现有接口不变；新增 `__debug.place()`
- [x] 1.6 `config.js` 增加 `CITY_ENABLED`（默认 true），关闭时 `place` 一律按球场处理
- [x] 1.7 阶段 A 回归：全量单测、轻量 e2e 全部通过，首包增量 ≤2 KB gzip，`/` 的首屏请求数与基线一致

## 2. 阶段 B：城市地图与体育场进出

- [x] 2.1 把原型的城市模块移植到 `src/world/`（kit、world、city、cbd、places、ships、macro、atmos、screens、flows、城市体育场外观、labels、live 镜头控制），改成 Vite 导入；去掉静态出图机位和录像钩子
- [x] 2.2 新增 `src/scenes/city.js`（地图场景，实现契约），通过动态 `import()` 独立分块；预取时机：悬停入口 300 ms 或球场空闲 10 秒
- [x] 2.3 镜头操控、悬停高亮与信息卡、切入飞行、场所间直飞、导览、闲置环绕，参数沿用原型的 `FLY`；`focus` 写入地址栏
- [x] 2.4 场所状态改为 `live` / `open-soon` / `planned`，删除跨链港入口；本期 `live` 只有体育场和钟楼
- [x] 2.5 新增 `src/world/data.js`（纯函数）：kind → 场所、城区热度倍数、入住率公式、招牌 5 档、光点节流（300 ms、全屏 ≤120）、光环队列（10 秒，TV 模式 6 秒）、悬停卡数字；写单测 `tests/world-data.test.mjs`
- [x] 2.6 地图订阅 `city:heat`、`city:events`、`feed:status`；清除原型里全部写死的示意数字，没有数据源的元素标“示意”；跨链桥车流标“示意”
- [x] 2.7 体育场两段式进场和出场：`src/place/transition.js`（DualPass、碗口遮罩、Grade 插值、过渡渲染目标 0.5 倍分辨率）、城市加载后空闲预热；低档改为黑场 200 ms 后淡入
- [x] 2.8 球场品牌区“Arc 不夜城 →”入口（双语，TV 和 `?capture` 下隐藏）；Esc 最后一层“返回城市”只在从地图进入时生效
- [x] 2.9 钟楼：出块心跳、区块高度、`eth_feeHistory` 每 60 秒（令牌桶 `ambient` 最低优先级、后台不读、降级先停）、雾分 3 档、城市说明面板
- [x] 2.10 城市脉搏条：10 分钟流转、全城事件、此刻最热城区、出块时间；数据不足时显示“统计中”
- [x] 2.11 标注防过载：总览只显示城区名、体育场和跨链桥；热点标签 ≤3（低档 ≤2）；首次访问 3 步提示（localStorage 只存界面偏好）

## 3. 阶段 C：VenueKit、施工中室内、降级、声音、双语、手机

- [x] 3.1 `src/venue/define.js`：`defineVenue()`、按需加载室内、进入过渡（飞到建筑前 → 推近 → 交叉淡入，约 1.7 秒）和倒放返回
- [x] 3.2 `src/venue/rules.js`：reducer 契约校验和 `replay()`；用 `tests/fixtures/city/` 写一个测试专用的示例 reducer，单测验证确定性和 `ref`、`reason` 必填
- [x] 3.3 `src/venue/period.js`：按真实时钟对齐、`roll()` 快照、保留 6 份；单测覆盖跨周期和空周期
- [x] 3.4 `src/venue/report-card.js`：1200×675 通用版式，复用 `fitText` 和战报弹窗的下载、分享；单测覆盖布局和空周期
- [x] 3.5 `src/venue/hud/`：scoreboard、ticker、feed-list、detail-card；链上文本只用 `textContent`；单测（jsdom 不可用时用纯函数生成节点描述）覆盖恶意字符串
- [x] 3.6 `src/venue/backfill.js`：2,000 块分段串行、令牌桶 `backfill` 优先级、`maxBytes` 截断、每页每场所一次、排除 `0xffff…fffe`；用假 rpc 写单测
- [x] 3.7 `src/venue/scene-kit.js`：室内调色预设、灯光组合、人形角色（复用 `players.js` 骨骼和姿态，可换装）、Canvas 招牌、发光精灵
- [x] 3.8 `src/venue/construction.js`：施工中室内（围挡、工作灯、两名工人、施工牌）；文案来自场所配置；汇兑所、造币厂、跨链桥、灯塔、售货机巷都使用它
- [x] 3.9 2D 降级地图（SVG 场所列表加真实数字），触发条件：`prefers-reduced-motion`、没有 WebGL2、最低档仍连续 5 秒低于 30 fps、`?lite`；分块 ≤8 KB gzip
- [x] 3.10 声音：城市底噪（WebAudio 合成）、地图和球场切换时交叉淡化 600 ms、背景音乐只在球场播放、全局开关有效
- [x] 3.11 `i18n.js` 增加全部城市、场所、钟楼、脉搏条、施工牌文案（中英）
- [x] 3.12 TV 模式（`?tv&place=map`）和手机竖屏（纵向构图、低档、底部抽屉、热点 ≤2）

## 4. 阶段 D：验收（主网只用小数据量）

- [x] 4.1 e2e 新增地图用例（emptyFeed 和 mock 路由，不打主网）：旧链接一致、`?place=map` 渲染、`focus` 深链、后退键、未知场所提示、`CITY_ENABLED=false`
- [x] 4.2 e2e：进出体育场 10 次、进出施工中室内 3 次；`getContext('webgl2')` 只调用 1 次；`renderer.info.memory` 回到基线 ±5%；离开 60 秒后回来比赛时钟连续
- [x] 4.3 e2e：Esc 层级（直接打开 `/` 不离开、从地图进入后返回）、减少动态效果走 2D 降级、英文地图、390×844 竖屏截图
- [x] 4.4 预算：高档总览 ≤280 draw call、≤30 万三角面；低档 ≤150、≤15 万；进场单帧最长 <25 ms（1440×900）；结果写入日志
- [x] 4.5 体积：首包增量 ≤5 KB gzip，城市分块 ≤60 KB gzip，2D 降级分块 ≤8 KB gzip
- [x] 4.6 主网轻量：`E2E_LIGHT=1 npm run e2e` 通过；地图停留 30 秒，悬停卡出现真实数字，`eth_feeHistory` ≤1 次；报告请求数和字节
- [x] 4.7 代码自查：没有写死的示意数字（grep 原型常量）、链上文本不进 `innerHTML`、没有新增依赖、注释和日志用中文、不读 `0xffff…fffe`
- [x] 4.8 写 `notes.md`（验收数据、截图路径、遗留项）；运行 `openspec validate add-city-map --strict`
