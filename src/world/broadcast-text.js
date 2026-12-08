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

export function broadcastText(entry, language, connected) {
  const zh = language === 'zh';
  const pick = (chinese, english) => zh ? chinese : english;
  const number = value => value.toLocaleString(language, { maximumFractionDigits: 0 });
  if (!entry) return connected ? pick('暂无新播报', 'No new broadcasts') : pick('正在连接', 'Connecting');
  const { place, kind, payload: p, sample } = entry;
  const prefix = names[place][zh ? 0 : 1] + ' · ';
  if (sample) {
    const n = number(sample.count), blocks = number(sample.blocks);
    if (place === 'agents') return prefix + pick(`近 ${blocks} 块 ${n} 条注册表事件（抽样）`, `${n} registry events in ${blocks} blocks (sampled)`);
    if (place === 'gallery') return prefix + pick(`近 ${blocks} 块铸造 ${n} 件（抽样）`, `${n} mints in ${blocks} blocks (sampled)`);
    if (place === 'exchange') return prefix + pick(`近 ${blocks} 块 ${n} 笔成交（抽样）`, `${n} trades in ${blocks} blocks (sampled)`);
    if (place === 'dock') return prefix + pick(`近 ${blocks} 块 ${n} 笔流动性变动（抽样）`, `${n} liquidity changes in ${blocks} blocks (sampled)`);
    if (place === 'post') return prefix + pick(`近 ${blocks} 块 ${n} 封信（抽样）`, `${n} letters in ${blocks} blocks (sampled)`);
    return prefix + pick(`近 ${blocks} 块 ${n} 笔成交（抽样）`, `${n} events in the last ${blocks} blocks (sample)`);
  }
  const amount = value => formatSummaryAmount(value, language);
  const value = () => amount(p.amount) + ' ' + (p.symbol ?? 'USDC');
  switch (kind) {
    case 'whale': {
      const to = REGISTRY.mainnet.bridge.contracts[p.to?.toLowerCase()];
      const bridge = to?.role === 'cctp';
      return prefix + value() + pick(bridge ? ' 大额转账驶向跨链桥' : ' 大额转账',
        bridge ? ' whale transfer heads to the bridge' : ' whale transfer');
    }
    case 'mint': return prefix + pick('新铸 ', 'Minted ') + value();
    case 'burn': return prefix + pick('销毁 ', 'Burned ') + value();
    case 'bridge': {
      const peer = CCTP_DOMAINS[p.domain] ?? (p.domain == null ? pick('未知链', 'Unknown chain') : pick('域 ', 'Domain ') + p.domain);
      const route = p.direction === 'in' ? peer + ' → Arc' : 'Arc → ' + peer;
      return prefix + route + ' ' + value();
    }
    case 'fx.settle': {
      const id = p.tradeIds?.at(-1);
      return prefix + pick('成交', 'Trade') + (id == null ? '' : ' #' + number(id)) + ' · ' + formatFxRate(p.rate);
    }
    case 'x402': return prefix + pick('一笔 ' + value() + ' 小额自动付款', 'a ' + value() + ' micropayment');
    case 'vault': {
      if (p.type === 'batch') return prefix + pick('批次已处理', 'Batch processed');
      const verb = p.type === 'withdraw' ? pick('提取 ', 'Withdrew ')
        : p.type === 'credit' ? pick('入账 ', 'Credited ') : pick('存入 ', 'Deposited ');
      if (!p.usdc) return prefix + pick('金库活动已确认', 'Vault activity confirmed');
      return prefix + verb + amount(Number(p.value) / 1e6) + ' USDC';
    }
  }
}
