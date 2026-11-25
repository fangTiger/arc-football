# Change: 声音与背景音乐、中英双语、USDC × 合作方标识位

## Why
现场只有画面没有声音，氛围不够；页面只有中文，不方便给海外朋友看；用户希望在品牌区体现 USDC 与足球俱乐部的合作。

## What Changes
- 新增 `stadium-audio` 能力：WebAudio 全程现场合成，不带任何音频文件——观众底噪、踢球/传球/抢断/射门/进球/扑救音效、裁判哨、原创的球场颂歌风格背景音乐、体育场混响。浏览器不允许自动播放，所以默认静音，点击声音按钮后开启，偏好记在本机。`public/audio/bgm.mp3` 存在时优先播放这个文件（用户自备有授权的音乐）。
- 新增中英双语：右上角语言按钮，**默认英文**，可切换中文；支持 `?lang=zh|en`；切换不刷新页面、不打断比赛。
- 品牌区新增「USDC × 合作方」标识位：标识图片由用户放在 `public/brand/` 下（项目本身不附带任何第三方商标文件），文件不存在时显示中性的「Live USDC on Arc」。
- **MODIFIED** 合规声明：不再禁止页面出现第三方标识，改为默认构建不包含任何真实球队标识；用户自己放入标识时，声明必须写明"与 Arc、Circle 及任何俱乐部无关联"。

## Impact
- Affected specs: stadium-audio（新增）、tx-presentation（双语、标识位、合规声明修改）
- Affected code: 新增 `src/i18n.js`、`src/audio/sound.js`；修改 `index.html`、`src/ui/hud.js`、`src/ui/card.js`、`src/ui/format.js`、`src/ui/hud.css`、`src/match/rules.js`、`src/render/stadium.js`、`src/config.js`、`src/main.js`、`tests/e2e.mjs`
