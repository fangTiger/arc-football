// 仅含元数据与纯查询，地图可直接引用。
const copy = (zh, en) => ({ zh, en });
const episode = (number, slug, zh, en, seconds, venues, tags, { status = 'coming', releasedAt } = {}) => ({
  number, slug, title: copy(zh, en), seconds, venues, tags, status, releasedAt,
});

export const series = [
  {
    id: 'night-school', title: copy('Arc 夜校', 'Arc Night School'),
    description: copy('跟 U 老师和小 402 一起，从底层原理看到链上应用。', 'Explore Arc with Prof. U and 402, from fundamentals to on-chain applications.'),
    seasons: [
      {
        title: copy('第一季 · Arc 底层', 'Season 1 · Arc Fundamentals'),
        episodes: [
          episode(1, 'ep01-arc-basics', 'Arc 是什么', 'What is Arc?', 150, ['council', 'clock'], ['arc']),
          episode(2, 'ep02-transaction', '一笔链上交易里有什么', "What's inside a transaction?", 150, ['stadium', 'lighthouse'], ['transactions']),
          episode(3, 'ep03-usdc-mint-burn', 'USDC 从哪来、到哪去', 'Where does USDC come from?', 120, ['mint'], ['stablecoins']),
          episode(4, 'ep04-cctp', '跨链（上）：CCTP 先销毁再铸造', 'Cross-chain I: CCTP burns and mints', 120, ['bridge'], ['cross-chain']),
          episode(5, 'ep05-gateway', '跨链（下）：Gateway 一份余额到处用', 'Cross-chain II: Gateway, one balance everywhere', 120, ['vault'], ['cross-chain']),
          episode(6, 'ep06-x402', '机器之间怎么付钱：x402', 'How machines pay: x402', 150, ['vending', 'arcade'], ['payments', 'agents']),
          episode(7, 'ep07-erc8004', 'AI 代理人的身份证：ERC-8004', 'ID cards for AI agents: ERC-8004', 150, ['agents'], ['agents']),
          episode(8, 'ep08-stablefx', '链上换外汇：StableFX', 'FX on-chain: StableFX', 150, ['fx'], ['markets']),
        ],
      },
      {
        title: copy('第二季 · Arc 上的生态', 'Season 2 · The Arc Ecosystem'),
        episodes: [
          episode(9, 'ep09-dex', '去中心化交易所：成交、流动性、行情', 'DEX: swaps, liquidity, prices', 180, ['bazaar', 'dock', 'exchange'], ['markets']),
          episode(10, 'ep10-approve', '授权（approve）是什么，为什么有风险', 'What does "Approve" really give away?', 150, ['keys'], ['security']),
          episode(11, 'ep11-smart-accounts', '智能账户：ERC-4337', 'Smart accounts: ERC-4337', 180, ['apartments'], ['accounts']),
          episode(12, 'ep12-lending', '链上借贷', 'Borrowing on-chain', 180, ['lending'], ['markets']),
          episode(13, 'ep13-token-launch', '发币：谁都能发，名字随便起', 'Launching a token', 120, ['launchpad'], ['tokens']),
          episode(14, 'ep14-contracts', '部署合约：初始化、升级、所有权', 'Deploying contracts: init, upgrade, owner', 120, ['workshop'], ['contracts']),
          episode(15, 'ep15-assets-nft', '资产上链和 NFT', 'Real assets and NFTs', 180, ['gold', 'gallery'], ['assets']),
          episode(16, 'ep16-card-payments', '链上支付进入现实：卡组织', 'Card payments on Arc', 150, ['post'], ['payments']),
        ],
      },
    ],
  },
  {
    id: 'after-class', title: copy('下课以后', 'After Class'),
    description: copy('U 老师和小 402 的原创连载短剧。', 'Original shorts featuring Prof. U and 402.'),
    seasons: [],
  },
];

export const episodesIn = show => show.seasons.flatMap(season => season.episodes);
export const allEpisodes = series.flatMap(episodesIn);
export const episodeBySlug = slug => allEpisodes.find(ep => ep.slug === slug);
export const seriesFor = ep => series.find(show => episodesIn(show).includes(ep));

export function filterEpisodes(episodes, { venue = '', query = '' } = {}) {
  const term = query.trim().toLowerCase();
  return episodes.filter(ep => (!venue || ep.venues.includes(venue)) &&
    (!term || Object.values(ep.title).some(title => title.toLowerCase().includes(term))));
}

export const episodesForVenue = id => filterEpisodes(allEpisodes, { venue: id });

const fixture = () => globalThis.__cityE2E?.cinema;
const mediaBase = () => fixture()?.mediaBase ?? import.meta.env?.VITE_CINEMA_MEDIA_BASE ?? '';
export function isReleased(ep, base = mediaBase()) {
  return Boolean(ep && base.trim() && (ep.status === 'released' || fixture()?.released?.includes(ep.slug)));
}

export function mediaUrls(ep, base = mediaBase()) {
  if (!isReleased(ep, base)) return null;
  const path = base.trim().replace(/\/+$/, '') + '/' + ep.slug;
  return { video: path + '.mp4', zh: path + '.zh.vtt', en: path + '.en.vtt', poster: path + '.jpg' };
}
