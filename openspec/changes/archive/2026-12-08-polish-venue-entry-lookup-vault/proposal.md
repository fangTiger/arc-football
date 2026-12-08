# Change: 进场默认展开与跟随、查地址不整页刷新、金库排队客户

## Why
12-08 验收反馈三条：
1. 每次进场所，卡片和列表应默认展开，镜头默认跟随。现在收起状态跨场所保留，跟随开关存在 localStorage，灯塔和邮局默认还是关闭。
2. 从场所详情点“查地址”跳到球场时，每次都要扫描很久。原因是链接整页刷新，内存里的扫描缓存全部丢失。
3. 金库两名排队客户的动作一直在抽搐：人追着按缓动移动的目标点走，走路和站立姿势逐帧来回切换。路线也不合理：同样两个人办完业务后绕回队尾，一直重复。

## What Changes
- **BREAKING（行为）**：每次进入场所（含从地图回到已挂起的场所），所有卡片恢复展开，镜头跟随恢复开启，包括灯塔和邮局。场所内的手动开关只在本次停留内有效，不再写 localStorage，也不再跨场所保留收起状态。
- 场所详情卡的“查地址”在页面内切到球场并打开查询面板，不再整页刷新，同一页面里的扫描缓存可以复用；新标签页打开时仍使用 `?addr=` 链接。
- 金库排队客户改为按时间直接摆位：只在真正移动时迈步，走路时朝向前进方向，排队和办理时朝向窗口。改为“从画外进场 → 排队 → 一号窗办理 → 从画外离开 → 换装后作为新客户再进场”，两人前后排队、互不穿插。

## Impact
- Affected specs: venue-kit（卡片可收起、桌面默认机位的持续活动）、address-lookup（查询缓存）、venue-vault（金库大厅场景）
- Affected code: `src/venue/hud/collapse.js`、`src/venue/camera-follow.js`、`src/venue/define.js`、`src/venue/hud/detail-card.js`、`src/place/router.js`、`src/scenes/stadium.js`、`src/venue/vault/scene.js`，以及相关单测与 e2e
