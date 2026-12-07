# 游戏厅技术设计

> 来自变更 2026-12-07-add-venue-arcade

### Decisions

### D1 列表配置
```js
// src/venue/arcade/catalog.js
export const ARCADE = [
  { id: 'mars-roadster', url: 'https://mars-roadster.vercel.app', author: 'Captain@mycndota',
    name: { zh: 'Mars Roadster（离地）', en: 'Mars Roadster' },
    kind: { zh: '3D 赛车', en: '3D racing' },
    pitch: { zh: '推进器超跑：三条赛道计时赛、多人道具赛，从沙漠公路冲上太空。',
             en: 'A thruster racer: time trials on three circuits, multiplayer item races, from desert road to orbit.' },
    wallet: { zh: '钱包可选（仅用于铸造首圈纪念 NFT）', en: 'Wallet optional (only to mint a first-lap NFT)' },
    screen: 'roadster' },
  { id: 'yarrow', url: 'https://yarrow-six.vercel.app/', author: 'Captain@mycndota',
    name: { zh: 'Yarrow（三易）', en: 'Yarrow' },
    kind: { zh: '易经占卜', en: 'I Ching reading' },
    pitch: { zh: '易经起卦与八字排盘，Arc 让每一次起卦都可验证。',
             en: 'I Ching and BaZi readings — Arc makes every casting verifiable.' },
    wallet: { zh: '每次 0.05 USDC（Arc 主网）', en: '0.05 USDC per reading (Arc mainnet)' },
    screen: 'yarrow' },
];
```
- 作者字段为 Captain@mycndota（12-07 用户确认两款都是自己做的）。
- url 只接受 https，打开时用 `window.open(url, '_blank', 'noopener,noreferrer')`。

### D2 屏幕画面（Canvas 程序绘制，不用外部图片）
- `roadster`：像素风公路向远处延伸，一辆小车加速，背景从沙漠渐变到星空，循环播放。
- `yarrow`：深色底上画朱红方印“易”，蓍草（细竖线）逐根分堆，最后排出一个卦象（六爻）。
- 空闲时轮播标题和一句话。

### D3 场景
- 霓虹游戏厅室内：一排 6 台街机，前两台是上面两个游戏，其余 4 台屏幕显示“即将上架 / COMING SOON”；还有地毯、霓虹灯条、兑币机（装饰）、几位玩家和围观者。
- 高档 ≤200 draw call、≤20 万三角面。
- 声音：8-bit 风的环境音，街机按键声，和其他场所一样受静音开关控制。
