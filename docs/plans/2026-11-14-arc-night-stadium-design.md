# Arc 夜场：设计说明（头脑风暴结论）

> 规范与技术细节见 `openspec/changes/arc-night-stadium/`（proposal / design / specs / tasks）。

## 一句话
足球是舞台，转账是主角：场上演最大的几笔，看台上每一个闪光都是一笔真实的 Arc USDC 转账，点开就能看到完整详情。

## 参考
- 质感：Mars Roadster——HDR 级光照、后期泛光、ACES、暗角、磨砂玻璃 HUD。
- 转账展示：Finalight——每笔转账都是一个可点击的光点，配详情卡、最新列表、底部统计条、TV 模式。

## 已确认的决定
1. 工程结构：Vite + npm three@0.180.0。
2. 范围：A 类缺陷修复 + 球员模型和动作升级 + 球场氛围升级 + 转账详情展示。
3. 不做：进球回放、录视频、公开部署（以后再说）。
