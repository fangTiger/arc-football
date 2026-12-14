import { cinemaEnabled, cinemaFixture, DEFAULT_MEDIA_BASE, mediaBase } from './media-config.js';
import { lang } from '../i18n.js';

export { cinemaEnabled, DEFAULT_MEDIA_BASE };

// 仅含元数据与纯查询，地图可直接引用。
const copy = (zh, en) => ({ zh, en });
// rev：片子重新上传（同名覆盖）时改成新日期，媒体地址带上 ?v=rev，浏览器才会丢掉旧缓存重新下载
const episode = (number, slug, zh, en, seconds, venues, tags, { media = slug, status = 'coming', releasedAt, dub, rev } = {}) => ({
  number, slug, media, title: copy(zh, en), seconds, venues, tags, status, releasedAt, dub, rev,
});
const nightSchoolRelease = { status: 'released', releasedAt: '2026-12-10' };

export const series = [
  {
    id: 'night-school', title: copy('Arc 夜校', 'Arc Night School'), shortTitle: copy('夜校', 'Night School'),
    description: copy('跟 U 老师和小 402 一起，从底层原理看到链上应用。', 'Explore Arc with Prof. U and 402, from fundamentals to on-chain applications.'),
    seasons: [
      {
        title: copy('第一季 · Arc 底层', 'Season 1 · Arc Fundamentals'),
        episodes: [
          episode(1, 'ep01-arc-basics', 'Arc 是什么', 'What is Arc?', 148, ['council', 'clock'], ['arc'], nightSchoolRelease),
          episode(2, 'ep02-transaction', '一笔链上交易里有什么', "What's inside a transaction?", 132, ['stadium', 'lighthouse'], ['transactions'], nightSchoolRelease),
          episode(3, 'ep03-usdc-mint-burn', 'USDC 从哪来、到哪去', 'Where does USDC come from?', 122, ['mint'], ['stablecoins'], nightSchoolRelease),
          episode(4, 'ep04-cctp', '跨链（上）：CCTP 先销毁再铸造', 'Cross-chain I: CCTP burns and mints', 121, ['bridge'], ['cross-chain'], nightSchoolRelease),
          episode(5, 'ep05-gateway', '跨链（下）：Gateway 一份余额到处用', 'Cross-chain II: Gateway, one balance everywhere', 118, ['vault'], ['cross-chain'], nightSchoolRelease),
          episode(6, 'ep06-x402', '机器之间怎么付钱：x402', 'How machines pay: x402', 133, ['vending', 'arcade'], ['payments', 'agents'], nightSchoolRelease),
          episode(7, 'ep07-erc8004', 'AI 代理人的身份证：ERC-8004', 'ID cards for AI agents: ERC-8004', 129, ['agents'], ['agents'], nightSchoolRelease),
          episode(8, 'ep08-stablefx', '链上换外汇：StableFX', 'FX on-chain: StableFX', 124, ['fx'], ['markets'], nightSchoolRelease),
        ],
      },
      {
        title: copy('第二季 · Arc 上的生态', 'Season 2 · The Arc Ecosystem'),
        episodes: [
          episode(9, 'ep09-dex', '去中心化交易所：成交、流动性、行情', 'DEX: swaps, liquidity, prices', 135, ['bazaar', 'dock', 'exchange'], ['markets'], nightSchoolRelease),
          episode(10, 'ep10-approve', '授权（approve）是什么，为什么有风险', 'What does "Approve" really give away?', 129, ['keys'], ['security'], nightSchoolRelease),
          episode(11, 'ep11-smart-accounts', '智能账户：ERC-4337', 'Smart accounts: ERC-4337', 126, ['apartments'], ['accounts'], nightSchoolRelease),
          episode(12, 'ep12-lending', '链上借贷', 'Borrowing on-chain', 155, ['lending'], ['markets'], nightSchoolRelease),
          episode(13, 'ep13-token-launch', '发币：谁都能发，名字随便起', 'Launching a token', 130, ['launchpad'], ['tokens'], { ...nightSchoolRelease, media: 'ep13-launch' }),
          episode(14, 'ep14-contracts', '部署合约：初始化、升级、所有权', 'Deploying contracts: init, upgrade, owner', 127, ['workshop'], ['contracts'], nightSchoolRelease),
          episode(15, 'ep15-assets-nft', '资产上链和 NFT', 'Real assets and NFTs', 157, ['gold', 'gallery'], ['assets'], { ...nightSchoolRelease, media: 'ep15-assets' }),
          episode(16, 'ep16-card-payments', '链上支付进入现实：卡组织', 'Card payments on Arc', 124, ['post'], ['payments'], { ...nightSchoolRelease, media: 'ep16-cards' }),
        ],
      },
    ],
  },
  {
    id: 'after-class', title: copy('下课以后', 'After Class'),
    description: copy('U 老师和小 402 的原创连载短剧。', 'Original shorts featuring Prof. U and 402.'),
    seasons: [{
      title: copy('第一季', 'Season 1'),
      episodes: [
        episode(1, 'after-class-ep01-here', '到！', '"Here!"', { zh: 87, en: 83 }, ['vending'], ['payments'],
          { status: 'released', releasedAt: '2026-12-11', dub: true, rev: '2026-12-13' }),
        episode(2, 'after-class-ep02-click', '点一下就好', '"Just One Click"', { zh: 84, en: 86 }, ['keys'], ['security'],
          { status: 'released', releasedAt: '2026-12-11', dub: true, rev: '2026-12-13' }),
        episode(3, 'after-class-ep03-stamp', '收到了吗？', '"No Backsies"', { zh: 81, en: 81 }, ['clock'], ['transactions'],
          { status: 'released', releasedAt: '2026-12-12', dub: true, rev: '2026-12-13' }),
        episode(4, 'after-class-ep04-rename', '这次一定——', '"New Name, Who Dis?"', { zh: 71, en: 68 }, ['launchpad'], ['security'],
          { status: 'released', releasedAt: '2026-12-12', dub: true, rev: '2026-12-13' }),
      ],
    }],
  },
];

export const episodesIn = show => show.seasons.flatMap(season => season.episodes);
export const allEpisodes = series.flatMap(episodesIn);
export const episodeBySlug = slug => allEpisodes.find(ep => ep.slug === slug);
export const seriesFor = ep => series.find(show => episodesIn(show).includes(ep));
export const episodeSeconds = ({ seconds }, language) => typeof seconds === 'number' ? seconds : seconds[language];

export function filterEpisodes(episodes, { venue = '', query = '' } = {}) {
  const term = query.trim().toLowerCase();
  return episodes.filter(ep => (!venue || ep.venues.includes(venue)) &&
    (!term || Object.values(ep.title).some(title => title.toLowerCase().includes(term))));
}

export const episodesForVenue = id => filterEpisodes(allEpisodes, { venue: id });

export function releaseTime(ep) {
  const date = ep?.releasedAt;
  if (typeof date !== 'string' || date.length !== 10) return null;
  const utc = new Date(date);
  return utc.toJSON()?.split('T')[0] === date ? +utc : null;
}

export function isReleased(ep, base = mediaBase(), now = Date.now()) {
  // 离线播放用例只开放已准备好本地媒体的集数。
  return Boolean(ep && base.trim() && (cinemaFixture()?.released?.includes(ep.slug) ?? (ep.status === 'released'))
    && (releaseTime(ep) ?? -Infinity) <= now);
}

export function mediaUrls(ep, base = mediaBase(), language = lang()) {
  if (!isReleased(ep, base)) return null;
  const { media, dub } = ep;
  const path = `${base.trim().replace(/\/+$/, '')}/${media}/${media}`;
  const localized = dub ? path + '.' + language : path;
  const v = ep.rev ? '?v=' + encodeURIComponent(ep.rev) : '';
  const urls = { video: localized + '.mp4' + v, zh: path + '.zh.vtt' + v, en: path + '.en.vtt' + v, poster: localized + '.jpg' + v };
  if (dub) {
    if (language !== 'zh') urls.zh = null;
    if (language !== 'en') urls.en = null;
    urls.dub = dub;
  }
  return urls;
}
