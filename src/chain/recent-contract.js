export const RECENT_VERSION = 1;
export const RECENT_MAX_AGE = 300_000;
export const RECENT_BLOCKS = 1200;
// 每场所按画面需要封顶（条数 / 上游字节 / 日志请求次数，先到为止）：
// 冷清场所 80 条足够；邮局、码头需要填满信格与堆场；交易所多交易对行情图需要更多点位。
export const RECENT_LIMITS = Object.freeze({
  launchpad: Object.freeze({ events: 80, bytes: 150_000, requests: 3 }),
  bridge: Object.freeze({ events: 80, bytes: 150_000, requests: 3 }),
  post: Object.freeze({ events: 120, bytes: 220_000, requests: 3 }),
  dock: Object.freeze({ events: 120, bytes: 200_000, requests: 3 }),
  exchange: Object.freeze({ events: 200, bytes: 320_000, requests: 4 }),
});
export const RECENT_MAX_EVENTS = Math.max(...Object.values(RECENT_LIMITS).map(limit => limit.events));
export const RECENT_VENUES = ['launchpad', 'bridge', 'post', 'dock', 'exchange'];
