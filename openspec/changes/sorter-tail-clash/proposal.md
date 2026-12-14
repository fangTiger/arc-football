# Change: 极速邮差改为长龙对撞 + 漂移加速

## Why
用户试玩淘汰赛版后认为仍不上头、加速太短：对抗靠精确切尾且回报小，输赢要等收班，规则过多，手感偏软。

## What Changes
- **BREAKING** 玩法改为 3 分钟 8 车长龙对撞：车头撞上别人长龙即翻车，整条龙散落可被哄抢，2 秒后重生；按已存分数排名
- 按住加速（3 秒加速条，用完烧车尾信）与漂移三级火花攒免费加速
- 邮筒收所有信，持续吸信需停留，按单次累计封数提升倍数；热门邮筒每 30 秒轮换 ×2；第 60/120 秒查岗；最后 20 秒收工冲刺
- 7 种性格 AI（新增夜猫子、愣头青），会躲龙、截路、捡散落信，也会失误翻车
- 删除班次淘汰、吨位对撞、截胡/复仇/连截分、加成门、包裹、币种邮筒匹配
- 手感反馈（顿帧、震屏、速度线、漂移火花、吸信瀑布、慢动作）列为验收项

## Impact
- Affected specs: minigame-sorter
- Affected code: src/minigames/sorter/*、src/venue/arcade/{catalog,screens}.js、tests/minigame-sorter-*.test.mjs、tests/e2e-city.mjs
