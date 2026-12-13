# Change: 游戏厅街机按受欢迎程度重排

## Why
用户按可玩性给小游戏排了序，游戏厅街机排和 HUD 列表应按这个顺序摆放，最好玩的放在最前。

## What Changes
- 街机顺序改为：Mars Roadster、合成大牛马、守桥人、飞刀夜巷、链上节拍、分拣邮差；Yarrow 仍在占卜亭
- 更新“第一批”场景描述为当前全部街机

## Impact
- Affected specs: venue-arcade
- Affected code: src/venue/arcade/catalog.js、tests/venue-arcade.test.mjs
