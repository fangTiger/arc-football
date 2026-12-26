# Design: 小游戏公共件（当前设计）

- `src/minigames/shared/u-teacher.js`：U 老师低多边形 3D 角色（约 1,072 三角面）。竖立扁圆柱币身，正面 Canvas 贴图画“$”、金框圆眼镜、粉腮、表情（idle/happy/surprised/hurt，贴图缓存复用），背面为蓝币背面与大号“$”；头顶 TubeGeometry 霓虹弧（青→白→粉顶点色）加半透明光晕弧；蓝色小手小脚。`facing: 'camera-up'` 后仰 40° 供俯视镜头，`'forward'` 供追尾镜头。`update(dt, { speed, firing })` 弹跳与摆手，`flash()` 受击闪白，`dispose()` 释放资源。另导出可实例化的小币兵几何与材质（每个 64 三角面）和 128×128 HUD 头像。
- `src/minigames/shared/best-score.js`：`createBestScore(id)`，localStorage 键 `arc-minigame-best:<id>`，`submit(n)` 返回 `{ best, isNew, gap }`，存储不可用时退化为内存。
- `src/minigames/shared/synth.js`：`createSynth(ctx, signal)`，首次手势后创建 AudioContext，随宿主静音挂起、随 signal 关闭；12 种合成音色，按音色限频、总并发 ≤ 24，压缩器兜底。
- 开发预览：`tools/preview-u-teacher.html`（不进构建），用于对照机位、表情和小币兵。

## 写实夜城背景
- **入口**：`src/minigames/shared/night-loader.js` 随各游戏加载（不到 1 kB），高画质、非触屏时才下载 `night/index.js`。网址加 `plain` 参数可看原背景。
- **换上的过程**：下载贴图和车模 → 搭建布景 → 编译着色器 → 离屏试画一帧 → 换上。任何一步失败都丢弃新背景，原背景从未被改动，进行中的一局不受影响。
- **部件**（`night/kit.js`）：楼体全部是一个实例化网格，窗户、店铺和招牌由着色器按楼面尺寸现算，房间有纵深；灯光在搭建时烘成两张小图，地面按图取光，因此灯再多也不增加绘制。半精度转换自己写，不用 three 的转换表，否则会被并进城市首包。
- **地面**（`night/ground.js`）：每个游戏用一段 GLSL 描述人行道、路缘和标线的位置，与原场景的可行区域一致。大道和江面另有镜面倒影，倒影相机只画第 1 层里的背景物体，不画角色和特效。
- **四个布景**：`avenue.js` 雨后大道，`river.js` 跨江大桥，`blocks.js` 老城街区，`crossing.js` 十字街口。极速邮差的楼体按街区分开，挡住玩家时淡出；飞刀夜巷和极速邮差的南侧楼压低，不挡镜头。
- **分块**：四个布景合成一个分块。拆开会在城市首包的依赖表里多登记几项，超出首包预算。
