import { eventKey } from '../hourly.js';
import { describeSwap, swapVolumeUsdc } from './swap.js';

export const NIGHT_MS = 30 * 60_000;
const MINUTE = 60_000, CLOSE_MS = 10 * MINUTE, RANK_MS = 5 * MINUTE;
const MAX_STALLS = 16, MAX_CROWD = 40;
const emptyNight = start => ({ start, count: 0, volumeUsdc: 0, pools: new Map(), minutes: new Map(), addresses: new Set(), blocks: null });
const magnitude = amount => amount < 0n ? -amount : amount;
const earlier = (a, b) => !a || b && b.at < a.at ? b : a;
const later = (a, b) => !a || b && b.at >= a.at ? b : a;

function identifyTrade(trade, pair) {
  if (trade.pair || (!pair && !trade.pairPending)) return trade;
  const identified = { ...trade, pair, pairPending: false };
  return { ...identified, ...describeSwap(identified) };
}

export function createBazaarRules() {
  const initialState = { seen: new Set(),
    pools: new Map(), rankAt: null, order: [], stalls: [], cluster: null, night: emptyNight(null), recent: [],
  };

  function reduce(state = initialState, { events, now }) {
    const pools = new Map(state.pools);
    const seen = events.length ? new Set(state.seen) : state.seen;
    const actions = [];
    const start = Math.floor(now / NIGHT_MS) * NIGHT_MS;
    const sameNight = state.night.start === start;
    const night = sameNight
      ? { ...state.night, pools: new Map(state.night.pools), minutes: new Map(state.night.minutes), addresses: new Set(state.night.addresses) } : emptyNight(start);
    let recent = sameNight ? state.recent : [];

    function updatePair({ pool, pair }) {
      const stall = pools.get(pool);
      const identify = trade => identifyTrade(trade, pair);
      if (stall) pools.set(pool, { ...stall, last: identify(stall.last), trades: stall.trades.map(identify) });
      recent = recent.map(trade => trade.pool === pool ? identify(trade) : trade);
      const row = night.pools.get(pool);
      const unresolved = row?.unresolved;
      if (!unresolved) return;
      const last = identify(unresolved.last);
      if (!pair) {
        if (!row.last) night.pools.set(pool, { ...row, label: last.label });
        return;
      }
      const volume = swapVolumeUsdc(unresolved.amount0, unresolved.amount1, pair);
      night.volumeUsdc += volume;
      night.pools.set(pool, { ...row, label: last.label, unit: last.unit, unresolved: null,
        volumeUsdc: row.volumeUsdc + volume,
        first: earlier(row.first, identify(unresolved.first)), last: later(row.last, last) });
    }

    function closeIdle() {
      for (const [pool, stall] of pools) {
        if (now - stall.lastAt < CLOSE_MS) continue;
        pools.delete(pool);
        actions.push({ type: 'close', pool, ref: stall.last.ref, reason: '临时摊位已连续十分钟无成交' });
      }
    }
    closeIdle();
    for (const event of events) {
      if (event.kind === 'pair') {
        updatePair(event);
        continue;
      }
      const key = eventKey(event);
      if (seen.has(key)) continue;
      seen.add(key);
      const { pool, at, block } = event;
      const previous = pools.get(pool);
      const action = { ...event, ...describeSwap(event), type: 'spark', opened: !previous };
      actions.push(action);
      if (at > now - CLOSE_MS) {
        const recent = [...(previous?.trades ?? []), action];
        pools.set(pool, { pool, lastAt: Math.max(at, previous?.lastAt ?? at),
          last: previous?.lastAt > at ? previous.last : action, trades: recent });
      }
      if (at < start || at >= start + NIGHT_MS) continue;
      const row = night.pools.get(pool);
      const minute = Math.floor(at / MINUTE) * MINUTE;
      night.count++;
      night.addresses.add(event.sender);
      night.volumeUsdc += action.volumeUsdc;
      night.minutes.set(minute, (night.minutes.get(minute) ?? 0) + 1);
      night.blocks = night.blocks ? [Math.min(night.blocks[0], block), Math.max(night.blocks[1], block)] : [block, block];
      const priced = action.price != null ? action : undefined;
      // 保留未识别成交的累计数量和价格端点，便于补足本夜统计。
      let unresolved = row?.unresolved;
      if (!priced) unresolved = {
        amount0: (unresolved?.amount0 ?? 0n) + magnitude(action.amount0),
        amount1: (unresolved?.amount1 ?? 0n) + magnitude(action.amount1),
        first: earlier(unresolved?.first, action), last: later(unresolved?.last, action),
      };
      night.pools.set(pool, {
        pool, label: action.label, count: (row?.count ?? 0) + 1, volumeUsdc: (row?.volumeUsdc ?? 0) + action.volumeUsdc,
        unit: action.unit, first: earlier(row?.first, priced), last: later(row?.last, priced),
        openedAt: row?.openedAt ?? (action.opened ? at : null), unresolved,
      });
    }

    const recentMinute = new Map();
    for (const [pool, stall] of pools) {
      const trades = stall.trades.filter(trade => trade.at > now - CLOSE_MS);
      if (trades.length !== stall.trades.length) pools.set(pool, { ...stall, trades });
      recentMinute.set(pool, trades.filter(trade => trade.at > now - MINUTE));
    }
    const epoch = Math.floor(now / RANK_MS);
    const order = state.order.filter(pool => pools.has(pool));
    const listed = new Set(order);
    for (const pool of pools.keys()) if (!listed.has(pool)) order.push(pool);
    if (epoch !== state.rankAt) {
      order.sort((a, b) => recentMinute.get(b).length - recentMinute.get(a).length
        || pools.get(b).lastAt - pools.get(a).lastAt || a.localeCompare(b));
    }
    let available = MAX_CROWD;
    function crowd(trades) {
      const addresses = new Set(trades.map(trade => trade.sender));
      const count = Math.min(available, addresses.size);
      available -= count;
      return count;
    }
    const stalls = order.slice(0, MAX_STALLS).map(pool => {
      const trades = recentMinute.get(pool);
      return { ...pools.get(pool), brightness: trades.length, crowd: crowd(trades) };
    });
    const overflow = order.slice(MAX_STALLS);
    const smallTrades = overflow.flatMap(pool => recentMinute.get(pool));
    const cluster = overflow.length ? { label: '小摊群', pools: overflow, brightness: smallTrades.length, crowd: crowd(smallTrades) } : null;
    recent = [...recent, ...actions.filter(action => action.type === 'spark')].slice(-50);
    return { state: { seen: seen.size > 4096 ? new Set([...seen].slice(-4096)) : seen, pools, rankAt: epoch, order, stalls, cluster, night, recent }, actions };
  }
  return { initialState, reduce };
}
