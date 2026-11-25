## 1. 球员
- [x] 1.1 新增 `src/render/pose.js`：纯函数 `computePose`（待机、跑动、门将准备、踢球、扑救、3 种庆祝），不依赖 three.js
- [x] 1.2 `tests/players-pose.test.mjs`：各动作关节角为有限数且在范围内；跑动频率随速度上升；庆祝种类取值 0–2；相同输入结果确定
- [x] 1.3 重写 `src/render/players.js` 部件表（躯干、脖子、头、4 种发型、短袖、上臂、前臂、手、短裤腰和裤腿、大腿、球袜、球鞋、背号、光环），每部件一个 InstancedMesh
- [x] 1.4 双色球衣：`aAccent` 实例属性 + `aTrim` 顶点遮罩；`config.js` 的 TEAM 新增 accent、keeperAccent、keeperGlove
- [x] 1.5 关节层级加入骨盆扭转、胸部反向扭转、脚踝、手；用 `computePose` 的结果平滑驱动；求加速度和转向角速度传入
- [x] 1.6 四向灯塔影子 InstancedMesh（canvas 贴图，随离地高度变淡）
- [x] 1.7 对外接口（players、pos、update、kick、dive、runTo、celebrate、select、flash、resetPositions）保持兼容；新增 setQuality

## 2. 球场与看台
- [x] 2.1 `textures.js`：去掉横向条纹，补点球点和中圈磨损；新增平铺草色细节贴图、角旗用贴图（如需要）、包厢窗带贴图
- [x] 2.2 pitch 材质 onBeforeCompile：随视角变化的割草条纹反光 + 随视距衰减的细节纹理（uDetail）
- [x] 2.3 修复观众下陷；观众改为身体 + 肤色头部的合并几何，扩充调色板
- [x] 2.4 座椅背顶点色条带、包厢窗带、顶棚桁架
- [x] 2.5 角旗（旗杆 + 顶点着色器飘动的旗面）
- [x] 2.6 远端替补席（顶棚、长凳、坐着的替补）和两端摄影记者
- [x] 2.7 stadium 新增 setQuality

## 3. 球、镜头、引擎
- [x] 3.1 `ball.js`：现代拼块贴图
- [x] 3.2 `camera.js`：详情近景参数调整
- [x] 3.3 `engine.js`：`onDegrade(fn)`；`main.js` 注册降级回调，`__debug.state()` 增加 `render`

## 4. 验证
- [x] 4.1 `tests/e2e.mjs`：断言 `render` 字段、绘制调用 ≤ 300、帧率 ≥ 45；保存远景和近景截图到 `fbshots/`
- [x] 4.2 `npm test` 与 `npm run e2e` 全部通过
- [x] 4.3 同步 `openspec/specs/stadium-render/spec.md` 和 `design.md`，然后归档
