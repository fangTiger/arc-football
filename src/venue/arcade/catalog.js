export const beatCabinet = {
  id: 'chain-beat', group: 'game', inline: () => import('../../minigames/beat/index.js'), author: 'Arc Night City',
  name: { zh: '链上节拍', en: 'Chain Beat' },
  kind: { zh: '节奏游戏', en: 'Rhythm game' },
  pitch: { zh: '每个音符都是 Arc 上的一笔真实转账，大额是长音，鲸鱼来了全场闪光。',
    en: 'Every note is a real USDC transfer on Arc — big ones are long notes, and whales light up the whole city.' },
  wallet: { zh: '不需要钱包', en: 'No wallet needed' },
  subtitle: { zh: '每个音符都是一笔真实转账。', en: 'Every note is a real transfer.' },
  controls: { zh: 'D F 空格 J K，或方向键加空格', en: 'D F Space J K, or arrow keys + Space' },
  screen: 'beat',
};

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
  beatCabinet,
];

const isHttps = url => typeof url === 'string' && /^https:\/\//i.test(url) && URL.canParse(url);

export function playableCabinets(entries = ARCADE) {
  return entries.filter(({ url, inline }) => isHttps(url) || typeof inline === 'function');
}

/** 地图“此刻”和记分牌用：可玩的街机数与占卜亭数 */
export function arcadeCounts(entries = playableCabinets()) {
  return {
    n: entries.filter(entry => entry.group !== 'fortune').length,
    booths: entries.filter(entry => entry.group === 'fortune').length,
  };
}

export function openCabinet({ url, inline }, browser = window) {
  if (typeof inline !== 'function' && isHttps(url)) browser.open(url, '_blank', 'noopener,noreferrer');
}
