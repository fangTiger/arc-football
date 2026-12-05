import { assembleBridge, assembleVault } from './bridge-assemble.js';
import { CITY_WHALE_THRESHOLDS, EURC_FALLBACK_RATE, ZERO } from '../config.js';

const SCALE = 1_000_000n;
const PRICE_TAGS = new Set([6000n, 8500n, 10000n]);
const tiers = Object.entries(CITY_WHALE_THRESHOLDS).reverse()
  .map(([tier, threshold]) => [tier, BigInt(threshold) * SCALE * SCALE]);

function compound(event, kind, payload) {
  const { id, hash, block, idx, address } = event;
  return { kind, id: `${id}:${kind}`, hash, block, idx, address, payload };
}

function settlement(transaction, transfers) {
  const steps = transaction.filter(e => e.kind.startsWith('fx.step') || e.kind === 'fx.makerDelegate');
  const anchor = steps.findLast(e => e.kind === 'fx.step3' || e.kind === 'fx.makerDelegate' || e.kind === 'fx.step5');
  if (!anchor) return null;

  let usdc = 0n, eurc = 0n;
  for (const { kind, payload } of transfers) {
    if (payload.from !== anchor.address) continue;
    if (kind === 'usdc.transfer') usdc += payload.amountRaw;
    if (kind === 'eurc.transfer') eurc += payload.amountRaw;
  }
  if (usdc <= 0n || eurc <= 0n) return null;

  const event = compound(anchor, 'fx.settle', {
    usdcOut: Number(usdc) / Number(SCALE),
    eurcOut: Number(eurc) / Number(SCALE),
    rate: Number((usdc * SCALE + eurc / 2n) / eurc) / Number(SCALE),
    tradeIds: [...new Set(steps.map(e => e.payload.tradeId))],
  });
  if (anchor.blockTime != null) event.blockTime = anchor.blockTime;
  return event;
}

function supply(event, kind, transfers, reason) {
  const { address, payload } = event;
  const crossChecked = transfers.some(t => t.address === address && t.payload.amountRaw === payload.amountRaw &&
    (kind === 'mint' ? t.payload.from === ZERO && t.payload.to === payload.to :
      t.payload.to === ZERO && t.payload.from === payload.from));
  const timing = event.blockTime == null ? {} : { blockTime: event.blockTime };
  return { ...compound(event, kind, { ...payload, reason: 'pending', ...reason, crossChecked }), ...timing };
}

function whale(event, lastSettle) {
  const eurc = event.kind === 'eurc.transfer';
  const knownRate = lastSettle?.rate;
  const estimated = eurc && !(Number.isFinite(knownRate) && knownRate > 0);
  const rate = eurc ? (estimated ? EURC_FALLBACK_RATE : knownRate) : 1;
  const usdRaw = event.payload.amountRaw * BigInt(Math.round(rate * Number(SCALE)));
  const tier = tiers.find(([, threshold]) => usdRaw >= threshold)?.[0];
  if (!tier) return null;
  const large = compound(event, 'whale', {
    ...event.payload, tier, amountUsd: Number(usdRaw) / Number(SCALE * SCALE), estimated,
  });
  if (event.blockTime != null) large.blockTime = event.blockTime;
  return large;
}

const chainOrder = (a, b) => a.block - b.block || a.idx - b.idx;

/** 聚合单轮原始事件，返回新增复合事件和供下一轮使用的最近汇率。 */
export function assemble(events, lastSettle = null, { pending = [], dropped } = {}) {
  const transactions = new Map();
  for (const event of [...events].sort(chainOrder)) {
    if (!transactions.has(event.hash)) transactions.set(event.hash, []);
    transactions.get(event.hash).push(event);
  }

  const prior = new Map();
  for (const event of pending) {
    if (!transactions.has(event.hash)) continue;
    if (!prior.has(event.hash)) prior.set(event.hash, []);
    prior.get(event.hash).push(event);
  }
  const result = [], resolved = new Map();
  for (const transaction of transactions.values()) {
    const transfers = transaction.filter(e => e.kind === 'usdc.transfer' || e.kind === 'eurc.transfer');
    const settled = settlement(transaction, transfers);
    if (settled) {
      result.push(settled);
      if (settled.payload.rate > 0) lastSettle = { ...settled.payload };
    }

    if (transaction.some(event => event.kind.startsWith('bridge.'))) {
      const waiting = prior.get(transaction[0].hash) ?? [];
      const supplies = transaction.filter(event => /\.(mint|burn)$/.test(event.kind))
        .map(event => ({ ...event, kind: event.kind.split('.')[1] }));
      const { bridges, reasons, messagesOnly, nonUsdc } = assembleBridge(transaction, [...waiting, ...supplies]);
      const supplyRefs = new Map();
      for (const { event, payload, vaultSupplyRef } of bridges) {
        if (vaultSupplyRef) supplyRefs.set(event, vaultSupplyRef);
        const timing = event.blockTime == null ? {} : { blockTime: event.blockTime };
        result.push({ ...compound(event, 'bridge', payload), ...timing });
      }
      for (const event of transaction) {
        if (event.protocol !== 'gateway') continue;
        const payload = assembleVault(event, supplyRefs.get(event));
        if (!payload) continue;
        const timing = event.blockTime == null ? {} : { blockTime: event.blockTime };
        result.push({ ...compound(event, 'vault', payload), ...timing });
      }
      for (const event of waiting) if (reasons.has(event.id)) resolved.set(event.id, reasons.get(event.id));
      for (const event of supplies) {
        if (reasons.has(event.id)) resolved.set(event.id, reasons.get(event.id));
      }
      if (dropped) {
        dropped.messagesOnly = (dropped.messagesOnly ?? 0) + messagesOnly;
        dropped.nonUsdc = (dropped.nonUsdc ?? 0) + nonUsdc;
      }
    }

    const used = new Set();
    for (const event of transaction) {
      const type = event.kind.split('.')[1];
      if (type === 'auth') {
        const { authorizer, nonce } = event.payload;
        const candidates = transfers.filter(t => t.kind === 'usdc.transfer' && t.payload.from === authorizer && !used.has(t.id));
        const matched = candidates.find(t => t.idx > event.idx) ?? candidates[0];
        if (matched) {
          used.add(matched.id);
          const { to, amount, amountRaw } = matched.payload;
          const sale = compound(event, 'x402', { payer: authorizer, payee: to, amount, nonce, priceTag: PRICE_TAGS.has(amountRaw) });
          if (event.blockTime != null) sale.blockTime = event.blockTime;
          result.push(sale);
        }
      } else if (type === 'mint' || type === 'burn') {
        result.push(supply(event, type, transfers, resolved.get(event.id)));
      } else if (type === 'transfer') {
        const large = whale(event, lastSettle);
        if (large) result.push(large);
      }
    }
  }
  return { events: result.sort(chainOrder), lastSettle, resolved };
}
