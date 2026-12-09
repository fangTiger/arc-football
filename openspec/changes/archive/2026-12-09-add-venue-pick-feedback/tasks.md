## 1. 通用件
- [x] 1.1 `src/venue/interact.js`：拾取（rAF 节流）、悬停高亮与手形、提示、点击回弹与闪光、选中保持、拖动阈值、减少动态效果、销毁
- [x] 1.2 流水行 / 列表行统一的悬停与按下样式

## 2. 场所接入
- [x] 2.1 迁移已有拾取：agents、apartments、arcade、bazaar、bridge、dock、exchange、fx、gallery、keys、mint、post、vault、vending（以及进行中的 workshop，如已存在）
- [x] 2.2 补可点物件：council、gold、lending、lighthouse
- [x] 2.3 确认每个场所点击后右侧出现对应详情卡

## 3. 测试
- [x] 3.1 单元：悬停 / 离开、点击与拖动区分、选中保持与取消、背景对象不可拾取
- [x] 3.2 e2e（离线）：抽查 4 个场所（含 council 与 lending）悬停手形、点击打开详情卡

## 4. 规范
- [x] 4.1 `openspec validate add-venue-pick-feedback --strict` 通过
