import { FX_BLOCK_SECONDS } from './config.js';

export const PERIOD_MS = 60 * 60_000;
export const CANDLE_MS = 5 * 60_000;
export const LANTERN_MS = 9000;
const IDLE_MS = 180_000, REPLAY_MS = 20_000;
const MAX_TRADES = 200;

const stepKinds = {
  'fx.step1': ['recorded', 1], 'fx.step2': ['takerFunded', 2],
  'fx.step3': ['makerFunded', 3], 'fx.makerDelegate': ['makerFunded', 3],
  'fx.step4': ['fees', 0], 'fx.step5': ['status', 0],
};
const refOf = event => ({ tx: event.hash, logIndex: event.idx });
const order = (a, b) => a.block - b.block || a.idx - b.idx;
const seatName = index => index < 26 ? String.fromCharCode(65 + index) : 'Z+' + (index - 25);

export function initialFxState() {
  return {
    trades: new Map(), seats: new Map(), seen: new Set(),
    settlements: [], transfers: [], lanterns: [], latest: null,
    replay: null, replaySlot: -1,
  };
}

function groupTransfers(events) {
  const transfers = new Map();
  for (const event of events) {
    if (event.kind !== 'eurc.transfer' && event.kind !== 'usdc.transfer') continue;
    const rows = transfers.get(event.hash) ?? [];
    rows.push(event);
    transfers.set(event.hash, rows);
  }
  return transfers;
}

// 只在结算对应单笔成交时为资金腿认领地址，避免把批量成交的汇总误记到某一单。
function paymentLegs(trade, escrow, rows) {
  const incoming = rows.filter(row => row.payload.to === escrow).map(row => row.payload);
  const outgoing = rows.filter(row => row.payload.from === escrow).map(row => row.payload);
  const makerReceipt = outgoing.find(leg => leg.to === trade.maker);
  const takerSymbol = trade.takerLeg?.symbol ?? outgoing.find(leg => leg.to === trade.taker)?.symbol ?? makerReceipt?.symbol;
  if (!takerSymbol) return null;
  const payment = symbol => {
    const received = outgoing.filter(leg => leg.symbol === symbol);
    const sent = incoming.filter(leg => leg.symbol === symbol);
    const from = symbol === takerSymbol ? trade.taker :
      sent.length === 1 ? sent[0].from : undefined;
    return { symbol, amount: symbol === 'USDC' ? trade.legs.usdc : trade.legs.eurc,
      from, to: received.length === 1 ? received[0].to : undefined };
  };
  return { taker: payment(takerSymbol), maker: payment(takerSymbol === 'USDC' ? 'EURC' : 'USDC') };
}

export function createFxRules({ blockSeconds = FX_BLOCK_SECONDS } = {}) {
  return {
    initialState: initialFxState(),
    reduce(previous = initialFxState(), { events, now, blockSeconds: measured }) {
      const secondsPerBlock = Number.isFinite(measured) && measured > 0 ? measured : blockSeconds;
      const state = { ...previous, lanterns: previous.lanterns.filter(lantern => lantern.until > now) };
      const actions = [];
      if (events.length) {
        state.trades = new Map(previous.trades);
        state.seats = new Map(previous.seats);
        state.seen = new Set(previous.seen);
        state.settlements = previous.settlements.slice();
        state.transfers = previous.transfers.slice();
      }

      const transfers = groupTransfers(events), used = new Set();
      const exchangeTransactions = new Set(events.filter(event => stepKinds[event.kind] || event.kind === 'fx.settle').map(event => event.hash));
      const touched = new Set();
      for (const event of events.slice().sort(order)) {
        const { kind, payload, block, idx, hash } = event;
        const step = stepKinds[kind];
        if (!step && kind !== 'fx.settle' && kind !== 'eurc.transfer') continue;
        const ref = refOf(event);
        const key = kind + '/' + hash + ':' + idx;
        const fresh = !state.seen.has(key);
        const at = event.blockTime ?? event.seenAt ?? now;
        const action = { ref, reason: kind, block, at, animate: !event.backfilled };
        state.seen.add(key);

        if (kind === 'eurc.transfer') {
          if (!fresh) continue;
          const exchange = exchangeTransactions.has(hash);
          const transfer = { ...action, kind: 'lantern', amount: payload.amount, amountRaw: payload.amountRaw,
            large: payload.amountRaw >= 10_000_000_000n, exchange };
          state.transfers.push(transfer);
          if (!event.backfilled && !exchange) {
            state.lanterns.push({ ...transfer, until: now + LANTERN_MS });
            actions.push(transfer);
          }
          continue;
        }

        const ids = step ? [payload.tradeId] : payload.tradeIds;
        for (const value of ids) {
          const id = String(value);
          const existing = state.trades.get(id);
          if (!fresh && !existing) continue;
          const newest = !existing || block > existing.lastBlock || (block === existing.lastBlock && idx > existing.lastIndex);
          const trade = { ...existing, id, steps: { ...existing?.steps },
            firstBlock: Math.min(existing?.firstBlock ?? block, block),
            lastBlock: newest ? block : existing.lastBlock, lastIndex: newest ? idx : existing.lastIndex };
          touched.add(id);
          state.trades.set(id, trade);
          let counter = step?.[1] ?? 4;
          if (step) {
            const previousStep = trade.steps[step[0]];
            if (!previousStep || block > previousStep.block || (block === previousStep.block && idx >= previousStep.idx)) {
              trade.steps[step[0]] = { tx: hash, block, idx };
              for (const field of ['quoteId', 'taker', 'maker', 'delegate', 'fees']) {
                if (payload[field] != null) trade[field] = payload[field];
              }
              if (kind === 'fx.step5') {
                trade.status = payload.newStatus;
                if (trade.status === 2) counter = 4;
              }
              if (kind === 'fx.step2') {
                const matches = (transfers.get(hash) ?? []).filter(row => row.idx < idx && !used.has(row.id) &&
                  row.payload.from === payload.taker && row.payload.to === event.address).sort(order);
                const leg = matches.at(-1);
                if (leg) {
                  used.add(leg.id);
                  const { symbol, amount, amountRaw: raw, from, to } = leg.payload;
                  trade.takerLeg = { symbol, amount, raw, from, to };
                }
              }
            }
          } else if (!trade.settle || order(trade.settle, event) <= 0) {
            trade.rate = payload.rate;
            trade.legs = { usdc: payload.usdcOut, eurc: payload.eurcOut };
            if (ids.length === 1 && transfers.has(hash)) {
              trade.paymentLegs = paymentLegs(trade, event.address, transfers.get(hash)) ?? trade.paymentLegs;
            }
            trade.settle = { ...action, idx, kind: 'settlement', tradeId: id, rate: payload.rate };
          }
          if (trade.maker) {
            if (!state.seats.has(trade.maker)) state.seats.set(trade.maker, seatName(state.seats.size));
            trade.seat = state.seats.get(trade.maker);
          }
          if (counter === 4) trade.settleBlock = Math.max(trade.settleBlock ?? block, block);
          if (trade.settleBlock != null) {
            trade.blockSeconds ??= secondsPerBlock;
            trade.seconds = (trade.settleBlock - trade.firstBlock) * trade.blockSeconds;
          }
          const previousCounter = existing?.counter ?? 0;
          trade.counter = Math.max(previousCounter, counter);
          if (fresh && counter > previousCounter) actions.push({ ...action, kind: 'counter', tradeId: id, counter,
            from: previousCounter });
        }

        if (kind === 'fx.settle' && fresh && ids.length) {
          // 同一笔资金流只能计一次。批量成交的汇率来自该笔交易汇总的两腿。
          const settlement = { ...action, kind: 'settlement', idx, tradeId: String(ids[0]), rate: payload.rate,
            usdc: payload.usdcOut, eurc: payload.eurcOut };
          state.settlements.push(settlement);
          actions.push(settlement);
        }
      }

      if (touched.size) {
        state.settlements = state.settlements.map(settlement => {
          const trade = touched.has(settlement.tradeId) && state.trades.get(settlement.tradeId);
          return trade ? { ...settlement, seat: trade.seat, maker: trade.maker, seconds: trade.seconds } : settlement;
        });
        const trim = [...state.trades].sort(([, a], [, b]) => b.lastBlock - a.lastBlock || b.lastIndex - a.lastIndex).slice(0, MAX_TRADES);
        state.trades = new Map(trim);
      }
      if (state.settlements !== previous.settlements) {
        state.settlements.sort(order);
        state.latest = state.settlements.at(-1) ?? null;
      }
      if (state.latest?.ref !== previous.latest?.ref) {
        state.replay = null;
        state.replaySlot = -1;
      }
      const idle = now - (state.latest?.at ?? now);
      if (state.latest && idle >= IDLE_MS) {
        const slot = Math.floor((idle - IDLE_MS) / REPLAY_MS);
        if (slot !== state.replaySlot) {
          const recent = state.settlements.slice(-5).reverse();
          state.replay = recent[slot % recent.length];
          state.replaySlot = slot;
          actions.push({ ...state.replay, kind: 'replay', reason: 'idle-replay', at: now });
        }
      }
      return { state, actions, activity: actions.filter(action => action.kind === 'settlement') };
    },
  };
}

export function visibleLanterns(lanterns) {
  // 同一交易的多条 EURC 日志保留在流水中，画面只展示一盏。
  const unique = new Map();
  for (const row of lanterns) {
    const tx = row.ref.tx;
    if (!unique.has(tx) || unique.get(tx).amount < row.amount) unique.set(tx, row);
  }
  const rows = [...unique.values()];
  return rows.length <= 15 ? rows : [...rows.slice(0, 14), { ...rows[14], overflow: rows.length - 14 }];
}

export function summarize(state, { start, end }) {
  const inPeriod = row => row.at >= start && row.at < end;
  const trades = state.settlements.filter(inPeriod);
  const transfers = state.transfers.filter(inPeriod);
  const candles = new Map(), seats = new Map();
  const seconds = [];
  let usdc = 0, eurc = 0, high = -Infinity, low = Infinity, largest = null;
  for (const trade of trades) {
    const { at, rate, seat } = trade;
    usdc += trade.usdc;
    eurc += trade.eurc;
    high = Math.max(high, rate);
    low = Math.min(low, rate);
    if (!largest || trade.usdc > largest.usdc) largest = trade;
    if (trade.seconds != null) seconds.push(trade.seconds);
    const slot = Math.floor(at / CANDLE_MS) * CANDLE_MS;
    const bar = candles.get(slot) ?? { at: slot, open: rate, high: rate, low: rate };
    candles.set(slot, { ...bar, high: Math.max(bar.high, rate), low: Math.min(bar.low, rate), close: rate });
    const entry = seats.get(seat) ?? { seat, maker: trade.maker, usdc: 0, trades: [] };
    entry.usdc += trade.usdc;
    entry.trades.push(trade);
    seats.set(seat, entry);
  }

  let firstBlock, lastBlock;
  for (const row of [...trades, ...transfers]) {
    firstBlock = Math.min(firstBlock ?? row.block, row.block);
    lastBlock = Math.max(lastBlock ?? row.block, row.block);
  }
  return {
    count: trades.length, usdc, vwap: eurc ? usdc / eurc : null,
    open: trades[0]?.rate, high: trades.length ? high : null, low: trades.length ? low : null, close: trades.at(-1)?.rate,
    candles: [...candles.values()], largest, seats: [...seats.values()].map(row => ({ ...row, share: row.usdc / usdc })),
    seconds, average: seconds.length ? seconds.reduce((sum, n) => sum + n, 0) / seconds.length : null,
    duration: [seconds.filter(n => n < 60).length, seconds.filter(n => n >= 60 && n < 300).length,
      seconds.filter(n => n >= 300).length],
    eurc: { count: transfers.length, volume: transfers.reduce((sum, row) => sum + row.amount, 0) },
    start, end, firstBlock, lastBlock,
  };
}
