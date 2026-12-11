# Change: 守桥人怪物更吓人，并且直接开局

## Why
试玩反馈：怪物是几何块，不够吓人；说明卡和练习段让开局节奏太慢，没有紧张感。

## What Changes
- 怪物重做成原创夜行怪造型：发光的眼睛、会张合的嘴和尖牙、尖刺与爪、行走或扑跳动画，配色压暗，只留眼睛与裂纹发光。
- 压迫感：怪群从雾里出现时先看到成片的眼睛；怪物接近防线时屏幕边缘泛红、低沉的吼声与心跳；靠近时扑击动作；击杀有碎裂效果。
- 两种 Boss 加强：登场咆哮、更大的体型、发光的弱点。
- **BREAKING** 去掉说明卡与练习段：打开即进入正式局，开场就有一波怪正在冲来；操作说明改为开局底部小字和暂停菜单里的一行说明。
- 渲染层对固定步长模拟做插值，高刷新率屏幕更顺滑。

## Impact
- Affected specs: minigame-bridge-hold
- Affected code: src/minigames/bridge-hold/*、tests/minigame-bridge-hold-*.test.mjs、tests/e2e-city-bridge-hold.mjs、tools/check-bundle.mjs（守桥人预算可适当上调）
