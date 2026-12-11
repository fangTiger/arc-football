# Change: 飞刀夜巷修正自动漂移、去掉卡顿、直接开局并加强画面

## Why
试玩反馈：U 老师没有操作时会一直朝右下方走；撞刀时画面会卡一下，整体不够顺滑，也不够炫；说明卡和练习场让开局节奏太慢，没有紧张感。

## What Changes
- 修正漂移：现在鼠标停在哪里，角色就一直朝那个屏幕方向走（镜头跟随，目标点每帧随镜头前移，永远走不到）。改为按住鼠标左键（或触屏按住）才朝光标移动，松开即平滑停下；只悬停鼠标不移动。键盘照旧。
- 顺滑：渲染层对固定步长模拟做插值，高刷新率屏幕上不再跳帧；取消撞刀 40 毫秒停画面，慢动作改为平滑缓入缓出；排查撞刀瞬间的卡顿（分配、DOM 写入等）。
- **BREAKING** 去掉说明卡与练习场：打开即进入正式局，三秒内就有刀比你多的追兵逼近；操作说明改为开局底部小字和暂停菜单里的一行说明。
- 画面加强：飞刀拖尾、撞刀冲击波与火花、冲刺速度线、被强敌逼近时屏幕边缘红色脉动、连杀大字、霓虹化 HUD。

## Impact
- Affected specs: minigame-orbit-blades
- Affected code: src/minigames/orbit-blades/*、tests/minigame-orbit-blades-*.test.mjs、tests/e2e-city-orbit-blades.mjs、tests/helpers/orbit-steer.mjs
