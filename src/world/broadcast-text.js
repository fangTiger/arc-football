import { CCTP_DOMAINS, REGISTRY } from '../city/registry.js';
import { formatSummaryAmount, formatFxRate } from '../venue/amount.js';

const places = {
  whale: 'lighthouse', mint: 'mint', burn: 'mint', bridge: 'bridge',
  'fx.settle': 'fx', x402: 'vending', vault: 'vault',
};
const names = {
  lighthouse: ['灯塔', 'Lighthouse'], mint: ['造币厂', 'The Mint'],
  bridge: ['跨链桥', 'Cross-chain Bridge'], fx: ['汇兑所', 'Night Exchange'],
  vending: ['售货机巷', 'Vending Alley'], vault: ['金库', 'The Vault'],
  bazaar: ['夜市', 'Night Bazaar'], keys: ['钥匙铺', 'Key Cutter'],
  gallery: ['链上画廊', 'Gallery'], agents: ['代理人事务所', 'Agent Registry'],
  exchange: ['交易所', 'Exchange'],
  dock: ['流动性码头', 'Liquidity Dock'],
  stadium: ['体育场', 'Stadium'], launchpad: ['发射台', 'Meme Launchpad'],
  gold: ['金店', 'Gold Counter'], apartments: ['公寓楼', 'Apartments'], post: ['邮局', 'Post Office'],
};

export function broadcastEvent({ kind, payload }) {
  return Object.hasOwn(places, kind) && payload ? { place: places[kind], kind, payload } : null;
}

export function broadcastTime(age, language) {
  const minutes = Math.floor(age / 60_000);
  return minutes ? new Intl.RelativeTimeFormat(language).format(-minutes, 'minute')
    .replace(/^(\d+)(?=分钟)/, '$1 ') : language === 'zh' ? '刚刚' : 'Just now';
}

export function broadcastShort(entry, language) {
  return broadcastText(entry, language, true, false, true);
}

export function broadcastText(entry, language, connected, withPlace = true, compact = false, festive) {
  const zh = language === 'zh';
  const pick = (chinese, english) => zh ? chinese : english;
  const number = value => value.toLocaleString(language, { maximumFractionDigits: 0 });
  if (!entry) return connected ? pick('暂无新播报', 'No new broadcasts') : pick('正在连接', 'Connecting');
  if (entry.rewind) return pick('回放 · ', 'Replay · ') +
    broadcastText({ ...entry, rewind: false }, language, connected, withPlace, compact, festive);
  const { place, kind, payload: p, sample } = entry;
  const prefix = withPlace ? names[place][zh ? 0 : 1] + ' · ' : '';
  const amount = value => formatSummaryAmount(value, language);
  const value = (full = false) => amount(p.amount) +
    (compact && !full && (!p.symbol || p.symbol === 'USDC') ? '' : ' ' + (p.symbol ?? 'USDC'));
  const route = () => {
    const peer = CCTP_DOMAINS[p.domain] ?? (p.domain == null ? pick('未知链', 'Unknown chain') : pick('域 ', 'Domain ') + p.domain);
    return p.direction === 'in' ? peer + ' → Arc' : 'Arc → ' + peer;
  };
  const seasonal = festive?.({ place, kind, p, sample, prefix, pick, value: () => value(true), number, compact, formatFxRate, route });
  if (seasonal) return seasonal;
  if (sample) {
    const n = number(sample.count);
    if (sample.incremental) {
      if (place === 'apartments') return prefix + pick(`新增 ${n} 户`, `${n} new ${sample.count === 1 ? 'resident' : 'residents'}`);
      const units = {
        bazaar: ['笔新成交', 'new trades'], keys: ['笔新授权', 'new approvals'],
        gold: ['笔新金店活动', 'new counter events'], post: ['笔新邮局活动', 'new postal events'],
        dock: ['笔新流动性变动', 'new liquidity changes'], gallery: ['件新铸作品', 'new artworks minted'],
        agents: ['条新注册表事件', 'new registry events'],
      };
      const [cn, en] = units[place];
      return prefix + pick(n + ' ' + cn + (compact ? '' : '（抽样）'), n + ' ' + en + (compact ? '' : ' (sampled)'));
    }
    const blocks = number(sample.blocks);
    if (place === 'agents') return prefix + pick(`近 ${blocks} 块 ${n} 条注册表事件（抽样）`, `${n} registry events in ${blocks} blocks (sampled)`);
    if (place === 'gallery') return prefix + pick(`近 ${blocks} 块铸造 ${n} 件（抽样）`, `${n} mints in ${blocks} blocks (sampled)`);
    if (place === 'exchange') return prefix + pick(`近 ${blocks} 块 ${n} 笔成交（抽样）`, `${n} trades in ${blocks} blocks (sampled)`);
    if (place === 'dock') return prefix + pick(`近 ${blocks} 块 ${n} 笔流动性变动（抽样）`, `${n} liquidity changes in ${blocks} blocks (sampled)`);
    if (place === 'post') return prefix + pick(`近 ${blocks} 块 ${n} 封信（抽样）`, `${n} letters in ${blocks} blocks (sampled)`);
    return prefix + pick(`近 ${blocks} 块 ${n} 笔成交（抽样）`, `${n} events in the last ${blocks} blocks (sample)`);
  }
  switch (kind) {
    case 'goal': return prefix + pick('进球', 'Goal') + (p.score ? ' · ' + p.score.join('–') : '');
    case 'record.volume': return prefix + (compact ? pick('单分钟纪录 · ', 'Minute record · ')
      : pick('观测期单分钟转账纪录 · ', 'Observed one-minute transfer record · ')) + value();
    case 'eurc.transfer':
    case 'usdc.transfer': return prefix + (compact ? pick('转账 ', 'Transfer ') + value() : value() + pick(' 转账', ' transfer'));
    case 'recent.launch': return prefix + pick('新代币发射', 'New token launched');
    case 'recent.listing': return prefix + pick('新流动性池', 'New liquidity pool');
    case 'recent.deploy': return prefix + pick('新住户入住', 'New resident moved in');
    case 'whale': {
      if (compact) return pick('大额转账 ', 'Whale transfer ') + value();
      const to = REGISTRY.mainnet.bridge.contracts[p.to?.toLowerCase()];
      const bridge = to?.role === 'cctp';
      return prefix + value() + pick(bridge ? ' 大额转账驶向跨链桥' : ' 大额转账',
        bridge ? ' whale transfer heads to the bridge' : ' whale transfer');
    }
    case 'mint': return prefix + pick('新铸 ', 'Minted ') + value();
    case 'burn': return prefix + pick('销毁 ', 'Burned ') + value();
    case 'bridge': return prefix + route() + (compact ? ' · ' : ' ') + value();
    case 'fx.settle': {
      const id = p.tradeIds?.at(-1);
      const trade = pick('成交', 'Trade') + (id == null ? '' : ' #' + number(id));
      return prefix + trade + (compact ? '' : ' · ' + formatFxRate(p.rate));
    }
    case 'x402': return prefix + (compact ? pick('自动付款 ', 'Micropayment ') + value()
      : pick('一笔 ' + value() + ' 小额自动付款', 'a ' + value() + ' micropayment'));
    case 'vault': {
      if (p.type === 'batch') return prefix + pick('批次已处理', 'Batch processed');
      const verb = p.type === 'withdraw' ? pick('提取 ', 'Withdrew ')
        : p.type === 'credit' ? pick('入账 ', 'Credited ') : pick('存入 ', 'Deposited ');
      if (!p.usdc) return prefix + pick('金库活动已确认', 'Vault activity confirmed');
      return prefix + verb + amount(Number(p.value) / 1e6) + (compact ? '' : ' USDC');
    }
  }
}
