# Change: 背景音乐改为公有领域的球场经典歌单，并部署到 Vercel

## Why
用户觉得合成的背景音乐不够有激情，希望用经典足球歌曲。欧冠会歌、Seven Nation Army 等有版权，不能放进公开部署；而 Glory Glory（共和国战歌）、《阿依达》凯旋进行曲、When the Saints Go Marching In 是英国及欧洲球场的传统助威曲，曲子本身是公有领域，美国军乐队的演奏录音属于美国联邦政府作品，也是公有领域。

## What Changes
- 内置歌单：三首美国军乐队演奏的公有领域录音（Wikimedia Commons），截取高潮段、响度统一到 -15 LUFS、128kbps MP3，共约 7.3MB；随机起播、顺序循环，底部显示曲名，点击切下一首。
- 优先级：用户自备 `audio/bgm.mp3` > 内置歌单 > 合成音乐（文件全部加载失败时回退）。
- 新增 `vercel.json`（Vite 构建、音频与哈希资源缓存头）和 `.vercelignore`。

## Impact
- Affected specs: stadium-audio
- Affected code: src/audio/sound.js、src/main.js、src/i18n.js、index.html、src/ui/hud.css、public/audio/*、vercel.json、.vercelignore、tests/e2e.mjs、README.md
