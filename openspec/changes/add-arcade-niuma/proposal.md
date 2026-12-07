# Change: 游戏厅接入《合成大牛马》（Workhorse Merge），在街机里直接玩

## Why
用户在另一个会话里完成了《合成大牛马》网页双语版（niuma 仓库 `feat/web-bilingual` 分支，默认英文，支持 `?lang=`，构建产物 688 KB，没有外部请求，`base: './'`），希望放进游戏厅的街机里。外链需要单独部署，体验也会跳出网站；同源内嵌不需要额外部署，可以在游戏厅里原地全屏游玩。

## What Changes
- **同步工具** `tools/sync-niuma.mjs`：
  - 在 niuma 工作目录（默认 `../niuma`，可用 `NIUMA_DIR` 指定）执行构建，把 `dist/` 复制到 `public/games/niuma/`；
  - 写入 `VERSION.json`，记录源分支、提交和构建时间；
  - 只做复制，不修改 niuma 仓库。
- **街机内嵌弹层** `src/minigames/host.js`（最小版）：
  - 带 `embed` 字段的街机项，介绍卡按钮写“开始玩 →”，点击后打开全屏弹层，用同源 iframe 加载游戏，并带上当前语言；
  - 打开期间城市渲染暂停；
  - 顶栏有游戏名和“← 回到游戏厅”；关闭时移除 iframe，释放内存。
  - 这个宿主以后由 add-minigame-sorter 扩展，支持页面内模块（`inline`）。
- **游戏厅**：
  - 新增一台可玩的街机“合成大牛马 / Workhorse Merge”；
  - 屏幕用 Canvas 画两个 Q 版小人相撞，炸出“升职！ / PROMOTED!”；
  - 计数变为 2 台街机 · 1 个占卜亭。
- `public/games/` 不计入首包预算（按需加载）。

## Capabilities
### Modified Capabilities
- `venue-arcade`：新增“街机内嵌游戏”需求。

## Impact
- 新增 `tools/sync-niuma.mjs`、`src/minigames/host.js`、`public/games/niuma/`（构建产物，约 700 KB）；改动 `src/venue/arcade/`、`tools/check-bundle.mjs`。
- 无链上请求，无外部请求。
