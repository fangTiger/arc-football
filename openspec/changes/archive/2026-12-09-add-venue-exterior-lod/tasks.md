## 1. 实现
- [x] 1.1 新增 `src/world/lod.js`：一级子对象分类（near / 原位保留 / far）、远景版生成（受光 + 发光两网格）、按距离带滞回切换
- [x] 1.2 `src/world/city.js`：`bake` 之后为除体育场外的场所生成远景版；`update` 中按 `opts.camera` 节流切换；`info.lod` 统计
- [x] 1.3 `src/scenes/city.js`：`__debug.place().render.lod` 统计
- [x] 1.4 为远景下需要保留的地标效果加 `lodKeep`（逐个场所检查总览截图后决定，至少检查灯塔、钟楼、汇兑所、跨链桥一侧）

## 2. 测试
- [x] 2.1 `tests/world-lod.test.mjs`：分类规则、远景版最多 2 个网格且不含透明件、滞回切换、体育场不参与、只改容器可见性
- [x] 2.2 `tests/e2e-city.mjs` 总览用例：总览下 `render.lod.far ≥ 15`；飞到某个场所后该场所为近景；悬停仍能命中场所
- [x] 2.3 总览截图前后对比（高档、低档各一张），记录绘制次数与三角面的前后实测值

## 3. 规范
- [x] 3.1 `openspec validate add-venue-exterior-lod --strict` 通过
