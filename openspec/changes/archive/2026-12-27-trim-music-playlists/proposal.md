# Change: 精简背景音乐歌单

## Why
15 首音乐超出需要，仍占 16.8 MB。

## What Changes
- 球场歌单由 3 首减为 2 首，去掉《阿依达》凯旋进行曲。
- 节日歌单由 12 首减为 4 首：《Jingle Bells》《Deck the Halls》《Carol of the Bells》和跨年用的《Auld Lang Syne》。
- 留下的都是公有领域录音，不再需要 CC BY 署名。

## Impact
- Affected specs: stadium-audio、season-xmas-audio
- Affected code: `src/audio/sound.js`、`src/season/xmas/audio/recordings.js`、`src/world/about.js`、`src/i18n.js`、`public/audio/`
