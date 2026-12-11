import assert from 'node:assert/strict';
import test from 'node:test';
import '../src/venue/launchpad/map-copy.js';
import { DICT, setLang } from '../src/i18n.js';
import { BRIDGE, LAYOUT } from '../src/world/catalog.js';
import { broadcastText } from '../src/world/broadcast-text.js';
import { placeSummary } from '../src/world/readouts.js';

const places = [...LAYOUT, BRIDGE];
const samples = Object.fromEntries(['gold', 'dock', 'apartments', 'bazaar', 'keys', 'post', 'gallery', 'agents']
  .map(id => [id, { count: 18, blocks: 20 }]));
samples.exchange = { count: 18, blocks: 20, perMinute: 108 };
samples.newsstand = { time: 0 };
samples.council = { proposers: 15 };
samples.lending = { utilization: .9 };
const newsTime = locale => new Date(0).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
const mock = {
  recent: { generatedAt: 120_000, venues: { post: { minutes: 2, toMs: 120_000, count: 999 } } },
  samples, feed: { lastBlock: 256, head: 256, window: { count: 42 } },
  status: { counts: { vault: 7 } },
  heat: { mint: { rate: .4 }, burn: { rate: .1 }, whale: { rate: 2 }, x402: { rate: 3 }, bridge: { rate: 0 } },
  settle: { rate: 1.0803 }, settleAt: 0,
};
const banned = /\b(?:tx|hash|x402|gateway|cctp|permit2|entrypoint|erc-20)\b|0x|哈希|#\d+\s*@/i;

for (const locale of ['zh', 'en']) {
  test(locale + ' 介绍文案齐全且不含技术词', () => {
    for (const { id, status } of places) {
      assert.ok(DICT[locale]['cityWhat_' + id], id);
      if (status !== 'planned') assert.ok(DICT[locale]['citySee_' + id], id);
    }
    for (const [key, value] of Object.entries(DICT[locale])) {
      if (!/^city(?:What|See)_/.test(key)) continue;
      assert.doesNotMatch(value, banned, key);
    }
  });

  test(locale + ' 每个场所的此刻文本及无数据状态', () => {
    setLang(locale);
    const expected = locale === 'zh' ? {
      stadium: '近 10 分钟转账 42 笔', mint: '铸造 0.4 笔/分 · 销毁 0.1 笔/分',
      bridge: '跨链 0.0 笔/分', fx: '1 EURC ≈ 1.0803 USDC · 2 分钟前',
      lighthouse: '大额转账 2.0 笔/分', vending: '小额付款 3.0 笔/分', vault: '已记录 7 笔',
      bazaar: '近 20 块 18 笔成交（抽样）', keys: '近 20 块 18 次授权（抽样）',
      dock: '近 20 块 18 笔流动性变动（抽样）', exchange: '成交 108 笔/分（抽样）',
      gallery: '近 20 块铸造 18 件（抽样）', agents: '近 20 块 18 条注册表事件（抽样）',
      council: '上次观察到 15 位提议者', lending: '上次离场最高利用率 90%', workshop: '进场后读取今日记录。',
      launchpad: '进场后读取今日发射记录。', cinema: '共 17 集 · 已上映 17 集',
      gold: '近 20 块 18 笔（抽样）', apartments: '近 20 块 18 次操作（抽样）',
      newsstand: '最新快讯 ' + newsTime(locale), clock: '区块高度 256', post: '近 20 块 18 封信（抽样）', arcade: '6 台街机 · 1 个占卜亭在营业',
    } : {
      stadium: '42 transfers in the last 10 min', mint: '0.4 mints/min · 0.1 burns/min',
      bridge: '0.0 crossings/min', fx: '1 EURC ≈ 1.0803 USDC · 2 min ago',
      lighthouse: '2.0 large transfers/min', vending: '3.0 micropayments/min', vault: '7 recorded',
      bazaar: '18 swaps in 20 blocks (sampled)', keys: '18 approvals in 20 blocks (sampled)',
      dock: '18 liquidity changes in 20 blocks (sampled)', exchange: '108 trades/min (sampled)',
      gallery: '18 mints in 20 blocks (sampled)', agents: '18 registry events in 20 blocks (sampled)',
      council: '15 proposers last visit', lending: 'Peak utilization at last exit 90%', workshop: 'Today’s records load after entry.',
      launchpad: 'Today’s launches load after entry.', cinema: '17 episodes · 17 released',
      gold: '18 in 20 blocks (sampled)', apartments: '18 actions in 20 blocks (sampled)',
      newsstand: 'Latest headline ' + newsTime(locale), clock: 'Block height 256', post: '18 letters in 20 blocks (sampled)', arcade: 'Games 6 · Fortune booth 1',
    };
    for (const place of places) {
      const text = placeSummary(place, mock, 120_000);
      assert.doesNotMatch(text, banned, place.id);
      assert.equal(text, expected[place.id], place.id);
      const empty = placeSummary(place, {});
      assert.doesNotMatch(empty, banned, place.id);
      const hasStaticSummary = place.status === 'planned' || ['arcade', 'workshop', 'launchpad', 'cinema'].includes(place.id);
      const fallback = ['bazaar', 'keys', 'gold', 'dock', 'exchange', 'apartments', 'post', 'newsstand', 'gallery', 'agents'].includes(place.id) ? 'cityFirstSample' : 'cityStats';
      const firstVisit = place.id === 'lending' ? DICT[locale].cityLendingFirstVisit : DICT[locale][fallback];
      assert.equal(empty, place.id === 'council' ? '' : hasStaticSummary ? expected[place.id] : firstVisit, place.id);
    }
    assert.equal(placeSummary(places.find(p => p.id === 'fx'), { feed: mock.feed }), DICT[locale].cityStats);
  });
}

test('邮局已开放，广播采用抽样读数，地图没有跑腿码头', () => {
  assert.equal(places.find(({ id }) => id === 'post').status, 'live');
  assert.equal(places.some(({ id }) => id === 'courier'), false);
  assert.equal(places.filter(({ status }) => status === 'planned' || status === 'open-soon').length, 0);
  const entry = { place: 'post', sample: samples.post };
  assert.equal(broadcastText(entry, 'zh', true), '邮局 · 近 20 块 18 封信（抽样）');
  assert.equal(broadcastText(entry, 'en', true), 'Post Office · 18 letters in 20 blocks (sampled)');
});
