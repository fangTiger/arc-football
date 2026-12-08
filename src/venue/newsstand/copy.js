import { lang } from '../../world/i18n-city.js';

const copy = {
  zh: {
    live: '实时新闻', official: '官方入口', search: '搜索新闻', coinHint: '如 USDC', channel: '频道', allChannels: '全部频道',
    coin: '币种', showAll: '显示全部接口结果', more: '加载更多', close: '关闭详情',
    loading: '正在读取快讯…', unavailable: '新闻暂时不可用，稍后重试', empty: '暂无快讯',
    noMatches: '最近 30 天没有相关新闻', detail: '新闻详情', ai: 'AI 生成，仅供参考',
    source: '来源', coins: '相关币种', original: '查看原文', provider: '方程式新闻详情',
    external: '外部链接 · 官方网站', waiting: '等待最新快讯', extra: '号外', editions: '街角报刊亭',
    count: (n, m) => `接口返回 ${n} 条，精确匹配 ${m} 条`,
  },
  en: {
    live: 'Live News', official: 'Official Links', search: 'Search news', coinHint: 'e.g. USDC', channel: 'Channel', allChannels: 'All channels',
    coin: 'Coin', showAll: 'Show all API results', more: 'Load more', close: 'Close details',
    loading: 'Loading news…', unavailable: 'News is temporarily unavailable. Try again later.', empty: 'No news yet',
    noMatches: 'No related news in the past 30 days', detail: 'News details', ai: 'AI-generated, for reference only',
    source: 'Source', coins: 'Related coins', original: 'Read original', provider: 'View on Equation News',
    external: 'External link · Official website', waiting: 'Waiting for the latest news', extra: 'EXTRA', editions: 'CORNER NEWSSTAND',
    count: (n, m) => `API returned ${n} · ${m} exact matches`,
  },
};

export const newsCopy = () => copy[lang()] ?? copy.en;
export const localNews = (value, language = lang()) => value?.[language] || value?.[language === 'zh' ? 'en' : 'zh'] || '';
export const headline = (item, language) => localNews(item.text, language).split(/\r?\n/u).find(line => line.trim())?.trim() || item.source;

export const officialLinks = [
  ['https://www.circle.com/pressroom', { zh: 'Circle 新闻室', en: 'Circle Pressroom' },
    { zh: '查看新闻稿和公司公告。', en: 'Press releases and company announcements.' }],
  ['https://www.circle.com/blog', { zh: 'Circle 博客', en: 'Circle Blog' },
    { zh: '阅读产品更新与行业文章。', en: 'Product updates and industry articles.' }],
  ['https://www.arc.io/blog', { zh: 'Arc 博客', en: 'Arc Blog' },
    { zh: '阅读 Arc 网络的进展与解读。', en: 'Arc network updates and perspectives.' }],
  ['https://developers.circle.com', { zh: 'Circle 开发者文档', en: 'Circle Developer Docs' },
    { zh: '浏览 API 参考和集成指南。', en: 'API references and integration guides.' }],
  ['https://docs.arc.io', { zh: 'Arc 文档', en: 'Arc Docs' },
    { zh: '查看网络资料和开发指南。', en: 'Network references and developer guides.' }],
];
