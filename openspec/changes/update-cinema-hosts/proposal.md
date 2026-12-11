# Change: 放映厅 U 老师与小 402 改为暖场主持，开演退场

## Why
放映厅台口两侧的 U 老师与小 402 立牌一直不动；开始放映后它们仍留在画面左右下角，而夜校正片本身就在画面两侧出现 U 老师和小 402，屏幕内外各有一对角色，显得重复又尴尬。

## What Changes
- 放映前两人是暖场主持：有待机动作（呼吸起伏、轻微摇摆、间隔小跳/挥手），选中节目时朝巨幕做“请看”的动作并换表情。
- 开始放映时两人随灯光变暗向台口外侧退场并淡出，放映期间不在画面里；暂停仍保持退场。
- 结束放映回到节目单后，两人从两侧回到台前并小跳一下。
- 减少动态效果时不做动作，开演时直接隐藏、结束后直接显示。

## Impact
- Affected specs: venue-cinema
- Affected code: src/venue/cinema/scene.js（必要时 src/cinema/poster.js 增加表情帧）、tests/cinema.test.mjs、tests/e2e-city-cinema.mjs
