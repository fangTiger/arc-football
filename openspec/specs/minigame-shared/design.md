# Design: 小游戏公共件（当前设计）

- `src/minigames/shared/u-teacher.js`：U 老师低多边形 3D 角色（约 1,072 三角面）。竖立扁圆柱币身，正面 Canvas 贴图画“$”、金框圆眼镜、粉腮、表情（idle/happy/surprised/hurt，贴图缓存复用），背面为蓝币背面与大号“$”；头顶 TubeGeometry 霓虹弧（青→白→粉顶点色）加半透明光晕弧；蓝色小手小脚。`facing: 'camera-up'` 后仰 40° 供俯视镜头，`'forward'` 供追尾镜头。`update(dt, { speed, firing })` 弹跳与摆手，`flash()` 受击闪白，`dispose()` 释放资源。另导出可实例化的小币兵几何与材质（每个 64 三角面）和 128×128 HUD 头像。
- `src/minigames/shared/best-score.js`：`createBestScore(id)`，localStorage 键 `arc-minigame-best:<id>`，`submit(n)` 返回 `{ best, isNew, gap }`，存储不可用时退化为内存。
- `src/minigames/shared/synth.js`：`createSynth(ctx, signal)`，首次手势后创建 AudioContext，随宿主静音挂起、随 signal 关闭；12 种合成音色，按音色限频、总并发 ≤ 24，压缩器兜底。
- 开发预览：`tools/preview-u-teacher.html`（不进构建），用于对照机位、表情和小币兵。
