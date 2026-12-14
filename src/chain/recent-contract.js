export const RECENT_VERSION = 1;
export { RECENT_MAX_AGE } from '../config.js';
export const RECENT_BLOCKS = 7200;
export const RECENT_MAX_MINUTES = 65;
export const RECENT_CURVE_MINUTES = 60;
export const RECENT_MINUTE_MS = 60_000;
export const RECENT_CDN_TTL_SECONDS = 60;
export const RECENT_CDN_STALE_SECONDS = 86_400;
export const RECENT_DISPLAY_MAX_AGE = (RECENT_CDN_TTL_SECONDS + RECENT_CDN_STALE_SECONDS) * 1000;
export const RECENT_REFRESH_AGE_MS = 120_000;
export const RECENT_REFRESH_DELAY_MS = 5000;
// 每场所按画面需要封顶（条数 / 上游字节 / 日志请求次数，先到为止）：
// 冷清场所 80 条足够；邮局、码头需要填满信格与堆场；交易所多交易对行情图需要更多点位。
const limit = (events, bytes, requests) => Object.freeze({ events, bytes, requests });

export const RECENT_LIMITS = Object.freeze({
  launchpad: limit(80, 150_000, 3),
  bridge: limit(80, 150_000, 3),
  post: limit(120, 220_000, 3),
  dock: limit(120, 200_000, 3),
  exchange: limit(200, 320_000, 4),
  mint: limit(80, 150_000, 3),
  vault: limit(80, 150_000, 3),
  fx: limit(80, 150_000, 3),
  lighthouse: limit(80, 320_000, 4), // 大额转账须从全部候选转账筛选。
  vending: limit(80, 200_000, 4), // 授权之后还要读对应付款人的资金腿。
  bazaar: limit(200, 320_000, 4), // 多个摊位同时展示成交。
  keys: limit(200, 280_000, 4), // 授权填充钥匙墙。
  gold: limit(80, 200_000, 3), // 代币候选日志比实际展示事件更密。
  apartments: limit(200, 320_000, 4), // 操作批次为公寓窗格提供住户和活动。
  workshop: limit(80, 150_000, 3),
  lending: limit(80, 150_000, 3),
  agents: limit(120, 200_000, 3), // 登记档案填充 96 个抽屉。
  gallery: limit(80, 200_000, 4), // 零地址转账候选含其他代币，展墙容纳 40 件。
});
export const RECENT_MAX_EVENTS = Math.max(...Object.values(RECENT_LIMITS).map(limit => limit.events));
export const RECENT_VENUES = Object.freeze(Object.keys(RECENT_LIMITS));
export const RECENT_CURVE_VENUES = Object.freeze(['stadium', ...RECENT_VENUES]);
export const RECENT_CURVE_KINDS = Object.freeze(['usdc.transfer', 'whale', 'mint', 'mint:EURC', 'burn', 'burn:EURC',
  'bridge:in', 'bridge:out', 'vault:deposit', 'vault:withdraw', 'vault:credit']);

// 近期读数的计数口径与快照回填一致。部分日志仅提供上下文。
export function countsRecentEvent(scope, { kind }) {
  switch (scope) {
    case 'post': return kind !== 'account';
    case 'exchange': return kind !== 'listing';
    case 'fx': return kind === 'fx.step1';
    case 'apartments': return kind !== 'before';
    default: return true;
  }
}
