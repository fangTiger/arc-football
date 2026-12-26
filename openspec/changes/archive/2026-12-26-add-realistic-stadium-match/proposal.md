# Change: 比赛场换成真人球员、满座真人看台和写实球场

## Why
整座城市和室内已经写实化，用户认可后要求“把网站剩余的全部做一遍”。比赛场是差距最大的一处：球员是几何体小人，观众是胶囊，草皮是均匀的亮绿色，场线过亮发光，看台四角露黑。

## What Changes
- 新增写实层，进入比赛场后按需加载同源素材；素材缺失、低画质、触屏或无 WebGL2 时保持原画面。
- 22 名球员换成真人：真实跑步、站立、庆祝动作，自制踢球、扑救和门将准备动作；穿双色队服，背后有号码，门将戴手套。
- 看台坐满真人观众（预渲染人物图块），进球时起立欢呼；看台四角补齐。
- 草皮、场线、看台混凝土、座椅、球网和灯光改为写实材质；四座灯塔按真实方向给出高光和影子。
- 替补席、教练和场边摄影记者换成真人。
- 转播机位降低并靠近场边，真人和看台占更多画面
- 不改变：比赛规则、数据、拼图内容、看台闪光的位置和拾取、界面、节日布置的时机。

## Impact
- Affected specs: stadium-render
- Affected code: `src/render/match/`（新增）、`src/render/players.js`、`src/render/stadium.js`、`src/render/camera.js`、`src/render/ball.js`、`src/scenes/stadium.js`、`tools/street-kit/blender/`、`public/assets/match/`（新增）
