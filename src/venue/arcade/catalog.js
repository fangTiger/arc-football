export const ARCADE = [
  { id: 'mars-roadster', group: 'game', url: 'https://mars-roadster.vercel.app', author: 'Captain@mycndota',
    name: { zh: 'Mars Roadster', en: 'Mars Roadster' },
    kind: { zh: '3D 赛车', en: '3D racing' },
    pitch: { zh: '推进器超跑：三条赛道计时赛、多人道具赛，从沙漠公路冲上太空。',
             en: 'A thruster racer: time trials on three circuits, multiplayer item races, from desert road to orbit.' },
    wallet: { zh: '钱包可选（仅用于铸造首圈纪念 NFT）', en: 'Wallet optional (only to mint a first-lap NFT)' },
    subtitle: { zh: '驾驶推进器超跑。', en: 'Race with thrusters.' },
    screen: 'roadster' },
  { id: 'yarrow', group: 'fortune', url: 'https://yarrow-six.vercel.app/', author: 'Captain@mycndota',
    name: { zh: 'Yarrow（三易）', en: 'Yarrow' },
    kind: { zh: '易经占卜', en: 'I Ching reading' },
    pitch: { zh: '易经起卦与八字排盘，Arc 让每一次起卦都可验证。',
             en: 'I Ching and BaZi readings — Arc makes every casting verifiable.' },
    wallet: { zh: '每次 0.05 USDC（Arc 主网）', en: '0.05 USDC per reading (Arc mainnet)' },
    subtitle: { zh: '分蓍草，起一卦。', en: 'Cast a hexagram with yarrow.' },
    screen: 'yarrow' },
];

const isHttps = url => typeof url === 'string' && /^https:\/\//i.test(url) && URL.canParse(url);

export function playableCabinets(entries = ARCADE) {
  return entries.filter(({ url }) => isHttps(url));
}

/** 地图“此刻”和记分牌用：可玩的街机数与占卜亭数 */
export function arcadeCounts(entries = playableCabinets()) {
  return {
    n: entries.filter(entry => entry.group !== 'fortune').length,
    booths: entries.filter(entry => entry.group === 'fortune').length,
  };
}

export function openCabinet({ url }, browser = window) {
  if (isHttps(url)) browser.open(url, '_blank', 'noopener,noreferrer');
}
