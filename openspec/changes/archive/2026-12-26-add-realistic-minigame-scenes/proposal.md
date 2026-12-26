# Change: 四个小游戏换成写实夜城场景

## Why
城市、室内和比赛场已经换成写实画面，守桥人、飞刀夜巷、极速邮差、链上节拍的背景仍是纯色方块和贴片窗，进入游戏像换了一个网站。

## What Changes
- 新增共用的写实夜城部件：夜空、有纵深房间的楼面、真实沥青和铺砖、湿地反光、水面倒影、路灯和真实车模
- 四个游戏各自布景：雨后大道（链上节拍）、跨江大桥（守桥人）、街区俯视（极速邮差）、十字街口（飞刀夜巷）
- 玩法、碰撞、镜头、U 老师、小币兵、敌人、飞刀、信件、车辆、音符和界面文字都不变
- 背景按需加载，低画质、触屏或素材失败时保留原画面

## Impact
- Affected specs: minigame-shared
- Affected code: `src/minigames/shared/night/`、四个游戏的 `scene.js`、`src/minigames/sorter/street.js`
