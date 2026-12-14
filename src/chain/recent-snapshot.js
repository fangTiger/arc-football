import { rememberCityActivity } from './recent-city-activity.js';
import { withDeadline } from './deadline.js';
import { RECENT_BLOCKS, RECENT_LIMITS, RECENT_MAX_AGE, RECENT_MAX_MINUTES, RECENT_VENUES, RECENT_VERSION } from './recent-contract.js';

const hash = /^0x[\da-f]{64}$/i;
const address = /^0x[\da-f]{40}$/i;
const pool = /^0x(?:[\da-f]{40}|[\da-f]{64})$/i;
const uint = n => Number.isSafeInteger(n) && n >= 0;
const age = (at, now) => uint(at) && now - at <= RECENT_MAX_AGE && at <= now + 10_000;
const kinds = { launchpad: ['launch'], post: ['in', 'out', 'account'], bridge: ['bridge'], exchange: [undefined, 'listing'] };

const cityKinds = {
  mint: ['mint', 'burn'],
  vault: ['vault'],
  fx: ['fx.step1', 'fx.step2', 'fx.step3', 'fx.makerDelegate', 'fx.step4', 'fx.step5'],
  lighthouse: ['whale'],
  vending: ['x402'],
};
const logKinds = {
  bazaar: [undefined], keys: [undefined], gold: ['price', 'mint', 'burn', 'transfer'],
  apartments: ['before', 'operation', 'deploy'],
  workshop: ['workshopLaunch', 'workshopUpgrade', 'workshopEstablish', 'workshopHandover'],
  lending: ['lendingSupply', 'lendingWithdraw', 'lendingBorrow', 'lendingRepay',
    'lendingSupplyCollateral', 'lendingWithdrawCollateral', 'lendingLiquidate', 'lendingAccrueInterest'],
  agents: ['agentRegistration', 'agentMetadata', 'agentFeedback', 'agentValidation'],
  gallery: ['galleryMint'],
};
const validAddresses = (...values) => values.every(value => address.test(value));
const decimal = value => typeof value === 'string' && /^\d{1,78}$/.test(value);
const amountFields = ['amount0', 'amount1', 'sqrtPriceX96'];
const PREFETCH_MAX_AGE = 180_000;
const VENUE_TIMEOUT = 1800;
const prefetched = new Map();
let prefetch;

function validCoverage(range, generatedAt, now) {
  if (!range) return false;
  const { fromBlock, toBlock, fromMs, toMs, minutes } = range;
  return uint(fromBlock) && uint(toBlock) && toBlock >= fromBlock && toBlock - fromBlock < RECENT_BLOCKS
    && uint(fromMs) && age(toMs, now) && toMs <= generatedAt + 10_000 && toMs >= fromMs
    && minutes === (toMs - fromMs) / 60_000 && minutes <= RECENT_MAX_MINUTES;
}

function restoreAmounts(event, fields) {
  for (const key of fields) {
    if (typeof event[key] !== 'string' || !/^-?\d{1,78}$/.test(event[key])) throw new TypeError('近期快照金额无效');
    event[key] = BigInt(event[key]);
  }
}

function decodeCityEvent(event, scope) {
  const { kind, payload } = event;
  if (!cityKinds[scope].includes(kind) || !hash.test(event.hash) || !uint(event.idx)
      || !uint(event.blockTime) || !address.test(event.address) || !payload) throw new TypeError('近期快照城市事件无效');
  switch (scope) {
    case 'mint':
      if (!['USDC', 'EURC'].includes(payload.symbol) || !Number.isFinite(payload.amount)
          || !(kind === 'mint' ? validAddresses(payload.to, payload.minter) : address.test(payload.from))) break;
      restoreAmounts(payload, ['amountRaw']);
      return event;
    case 'vault': {
      const { type, token } = payload;
      if (!address.test(token) || !['deposit', 'withdraw', 'batch', 'credit'].includes(type)) break;
      if (type !== 'batch') restoreAmounts(payload, type === 'withdraw' ? ['value', 'fee'] : ['value']);
      return event;
    }
    case 'fx':
      restoreAmounts(payload, ['tradeId']);
      if (kind === 'fx.step4') {
        if (payload.fees?.length !== 2 || !Array.isArray(payload.fees)) break;
        restoreAmounts(payload.fees, [0, 1]);
      }
      if (kind === 'fx.step1' && !hash.test(payload.quoteId)
          || kind === 'fx.step2' && !address.test(payload.taker)
          || ['fx.step3', 'fx.makerDelegate'].includes(kind) && !address.test(payload.maker)
          || kind === 'fx.makerDelegate' && !address.test(payload.delegate)
          || kind === 'fx.step5' && !uint(payload.newStatus)) break;
      return event;
    case 'lighthouse':
      if (!validAddresses(payload.from, payload.to) || !['blue', 'white', 'gold'].includes(payload.tier)
          || !Number.isFinite(payload.amount) || !Number.isFinite(payload.amountUsd) || !['USDC', 'EURC'].includes(payload.symbol)) break;
      restoreAmounts(payload, ['amountRaw']);
      return event;
    case 'vending':
      if (!validAddresses(payload.payer, payload.payee) || !hash.test(payload.nonce) || !Number.isFinite(payload.amount)) break;
      return event;
  }
  throw new TypeError('近期快照城市事件载荷无效');
}

function decodeVenueLog(event, scope) {
  const { kind } = event;
  if (!logKinds[scope].includes(kind)) throw new TypeError('近期快照场所事件类型无效');
  switch (scope) {
    case 'bazaar':
      if (!pool.test(event.pool) || !['v3', 'v4'].includes(event.version) || !address.test(event.sender)
          || event.version === 'v3' && !address.test(event.recipient)) break;
      restoreAmounts(event, amountFields);
      return event;
    case 'keys':
      if (!validAddresses(event.owner, event.token, event.spender) || typeof event.permit2 !== 'boolean') break;
      restoreAmounts(event, ['amount']);
      return event;
    case 'gold':
      if (!validAddresses(event.from, event.to) || kind === 'price' && (!pool.test(event.pool) || !Number.isFinite(event.price))) break;
      restoreAmounts(event, kind === 'price' ? ['amount', ...amountFields] : ['amount']);
      return event;
    case 'apartments':
      if (kind === 'before') return event;
      if (!validAddresses(event.sender, event.paymaster) || !hash.test(event.userOpHash)) break;
      if (kind === 'deploy' && !address.test(event.factory) || kind === 'operation' && typeof event.success !== 'boolean') break;
      if (kind === 'operation') restoreAmounts(event, ['nonce', 'gasCost', 'gasUsed']);
      return event;
    case 'workshop':
      if (!address.test(event.address) || !Array.isArray(event.evidence?.topics)
          || !event.evidence.topics.every(value => hash.test(value)) || !/^0x(?:[\da-f]{64})?$/i.test(event.evidence.data)
          || kind === 'workshopUpgrade' && !address.test(event.implementation)
          || ['workshopEstablish', 'workshopHandover'].includes(kind) && !validAddresses(event.owner, event.previousOwner)) break;
      if (kind === 'workshopLaunch') restoreAmounts(event, ['version']);
      return event;
    case 'lending':
      if (!hash.test(event.market) || kind !== 'lendingAccrueInterest' && !address.test(event.actor)) break;
      restoreAmounts(event, kind === 'lendingAccrueInterest' ? ['raw', 'rate'] : ['raw']);
      return event;
    case 'agents':
      if (!address.test(event.registry) || event.agentId != null && !decimal(event.agentId)
          || kind === 'agentRegistration' && (!decimal(event.agentId) || !address.test(event.owner))) break;
      return event;
    case 'gallery':
      if (!validAddresses(event.series, event.recipient) || !decimal(event.tokenId)) break;
      return event;
  }
  throw new TypeError('近期快照场所事件载荷无效');
}

function decodeEvent(event, scope, range) {
  const { block, kind, at, ref, payload } = event;
  if (!uint(block) || block < range.fromBlock || block > range.toBlock || (kinds[scope] && !kinds[scope].includes(kind))) {
    throw new TypeError('近期快照事件类型或区块无效');
  }
  if (cityKinds[scope]) return { ...decodeCityEvent(event, scope), backfilled: true, animate: false };
  if (scope === 'bridge') {
    if (!hash.test(event.hash) || !uint(event.idx) || !uint(event.blockTime) || !payload
        || !['in', 'out'].includes(payload.direction) || !['cctp', 'gateway'].includes(payload.protocol)) {
      throw new TypeError('近期快照跨链事件无效');
    }
    restoreAmounts(payload, payload.feeRaw == null ? ['amountRaw'] : ['amountRaw', 'feeRaw']);
    return { ...event, backfilled: true, animate: false };
  }
  if (!hash.test(ref?.tx) || !uint(ref.logIndex) || !uint(at) || at > 8.64e15) throw new TypeError('近期快照事件标识无效');
  if (logKinds[scope]) return { ...decodeVenueLog(event, scope), animate: false };
  if (scope === 'post') {
    if (!address.test(event.wallet)) throw new TypeError('近期快照邮局事件无效');
    if (kind !== 'account') restoreAmounts(event, ['amount', 'settlementAmount']);
  } else if (scope === 'dock') {
    if (!pool.test(event.pool) || !['add', 'remove'].includes(event.type) || !['v3', 'v4'].includes(event.version)) {
      throw new TypeError('近期快照流动性事件无效');
    }
    restoreAmounts(event, event.version === 'v4' ? ['liquidityDelta'] : ['liquidityDelta', 'amount0', 'amount1']);
  } else if (scope === 'exchange') {
    if (!pool.test(event.pool) || !['v3', 'v4'].includes(event.version)) throw new TypeError('近期快照交易无效');
    if (kind === 'listing') {
      if (!address.test(event.pair?.token0) || !address.test(event.pair?.token1)) throw new TypeError('近期快照池键无效');
    } else restoreAmounts(event, ['amount0', 'amount1', 'sqrtPriceX96']);
  } else if (!address.test(event.address) || !Array.isArray(event.evidence?.topics) || !hash.test(event.evidence.data)) {
    throw new TypeError('近期快照发射事件无效');
  }
  return { ...event, animate: false };
}

export function isRecentSnapshotFresh(snapshot, now = Date.now()) {
  return age(snapshot?.generatedAt, now);
}

function validSnapshot(data, net, scope, now) {
  return data?.version === RECENT_VERSION && data.net === net && data.scope === scope
    && isRecentSnapshotFresh(data, now) && validCoverage(data.coverage, data.generatedAt, now)
    && Array.isArray(data.events) && data.events.length <= RECENT_LIMITS[scope].events;
}

function decodeSnapshot(data) {
  const snapshot = { ...data, events: data.events.map(event => decodeEvent(event, data.scope, data.coverage)) };
  rememberCityActivity(snapshot);
  return snapshot;
}

function freshPrefetch(data, time) {
  return data && time - Math.min(data.generatedAt, data.coverage.toMs, data.fetchedAt) <= PREFETCH_MAX_AGE;
}

function storePrefetch(scope, data, fetchedAt) {
  const entry = { ...data, fetchedAt };
  if (!validSnapshot(entry, 'mainnet', scope, fetchedAt) || !freshPrefetch(entry, fetchedAt)) return;
  const previous = prefetched.get(scope);
  if (!freshPrefetch(previous, fetchedAt) || entry.coverage.toBlock >= previous.coverage.toBlock) prefetched.set(scope, entry);
}

export function prefetchRecentSnapshots(net, { fetch = globalThis.fetch, now = Date.now } = {}) {
  if (net !== 'mainnet') return;
  if (prefetch) return prefetch.task;
  const startedAt = now();
  const task = withDeadline(5000, async signal => {
    const response = await fetch('/api/recent?venue=all', { signal, priority: 'low' });
    if (!response.ok) return;
    const data = await response.json();
    signal.throwIfAborted();
    if (data?.version !== RECENT_VERSION || data.net !== net || data.scope !== 'all') return;
    const fetchedAt = now();
    for (const scope of RECENT_VENUES) {
      storePrefetch(scope, data.venues?.[scope], fetchedAt);
    }
  }).catch(() => undefined).finally(() => { prefetch = undefined; });
  prefetch = { startedAt, task };
  return task;
}

export async function loadVenueSnapshot(net, scope, {
  waitForPrefetch = false, waitMs = 1500, now = Date.now, signal, fetch = globalThis.fetch, allowSingle = true,
} = {}) {
  if (net !== 'mainnet' || !RECENT_VENUES.includes(scope)) return;
  let cached = prefetched.get(scope);
  const startedAt = now();
  const remaining = waitForPrefetch && prefetch ? waitMs - (startedAt - prefetch.startedAt) : 0;
  if (!freshPrefetch(cached, now()) && remaining > 0) {
    // 等待仅影响本次进场，离开场所或等候超时均不取消共享预取。
    await withDeadline(remaining, () => prefetch.task, signal).catch(() => undefined);
    cached = prefetched.get(scope);
  }
  if (signal?.aborted) return;
  if (freshPrefetch(cached, now()) && validSnapshot(cached, net, scope, now())) {
    try {
      // 只解析进场时需要的数据，保留原始条目供下一次回放。
      return decodeSnapshot(structuredClone(cached));
    } catch {
      prefetched.delete(scope);
    }
  }
  if (allowSingle) return loadRecentSnapshot(net, scope, {
    fetch, now, signal, timeoutMs: Math.max(VENUE_TIMEOUT - waitMs, VENUE_TIMEOUT - (now() - startedAt)),
    save: true,
  });
}

/** 每次调用至多发出一个同源请求，取消或超时后不提交结果。 */
export async function loadRecentSnapshot(net, scope, {
  fetch = globalThis.fetch, now = Date.now, signal, timeoutMs = VENUE_TIMEOUT, save = false,
} = {}) {
  if (net !== 'mainnet' || !RECENT_VENUES.includes(scope)) return;
  try {
    return await withDeadline(timeoutMs, async active => {
      const response = await fetch('/api/recent?venue=' + scope, { signal: active });
      if (!response.ok) return;
      const data = await response.json();
      active.throwIfAborted();
      const fetchedAt = now();
      if (!validSnapshot(data, net, scope, fetchedAt)) return;
      const snapshot = decodeSnapshot(save ? structuredClone(data) : data);
      if (save) storePrefetch(scope, data, fetchedAt);
      return save ? { ...snapshot, fetchedAt } : snapshot;
    }, signal);
  } catch { return undefined; }
}
