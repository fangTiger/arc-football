import { REGISTRY, ROLES } from '../../city/registry.js';
import { CITY_WHALE_THRESHOLDS, ZERO } from '../../config.js';
import { BRIDGE, LAYOUT } from '../../world/catalog.js';
import { isTxHash } from '../rules.js';

export const WATCH_MS = 60 * 60_000;
const POD_MS = 120_000;
const BEAM_MS = 4_000;
const MAX_WHALES = 500;
const PLACES = new Map([...LAYOUT, BRIDGE].map(place => [place.id, place]));
const TIER_NAMES = { blue: '蓝档', white: '白档', gold: '金档' };
const ADDRESS = /^0x[\da-f]{40}$/i;

function hash32(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export function lighthouseSeaPosition(tx) {
  const [x, z] = PLACES.get('lighthouse').pos;
  // 航标朝北（负 z）。在前方 ±30° 内用交易哈希分别确定距离和方位。
  const distance = 600 + 600 * hash32(tx) / 2 ** 32;
  const angle = (hash32('sea:' + tx) / 2 ** 32 - 0.5) * Math.PI / 3;
  return [x + Math.sin(angle) * distance, 0, z - Math.cos(angle) * distance];
}

export function lighthousePlacePosition(place, reason) {
  const { pos: [x, z], y = 0 } = PLACES.get(place);
  return { place, position: [x, y, z], reason };
}

function resolveLanding({ from, to, ref }, registry, roles) {
  for (const [address, side] of [[to, '收款方'], [from, '付款方']]) {
    const contract = registry?.bridge?.contracts[address] ?? roles[address] ?? registry?.contracts[address];
    if (contract?.name === 'GatewayWallet') return lighthousePlacePosition('vault', side + '为 GatewayWallet');
    if (contract?.role === 'cctp' || contract?.role === 'gateway')
      return lighthousePlacePosition('bridge', side + '为跨链合约 ' + contract.name);
    if (contract?.role === 'fx') return lighthousePlacePosition('fx', side + '为 FxEscrow');
  }
  if (from === ZERO) return lighthousePlacePosition('mint', '付款方为零地址，属于铸造型转账');
  return { place: 'sea', position: lighthouseSeaPosition(ref.tx), reason: '双方地址未命中场所，按交易哈希选取海面落点' };
}

export function lighthouseLanding(transfer, net) {
  const key = net?.key ?? 'mainnet';
  return resolveLanding(transfer, REGISTRY[key], ROLES[key] ?? {});
}

function toBeam(event, now, registry, roles) {
  const { hash, idx, block, blockTime, seenAt, payload } = event;
  const { from, to, tier, amount, amountRaw, amountUsd, estimated, symbol } = payload ?? {};
  if (!isTxHash(hash) || !Number.isSafeInteger(idx) || idx < 0 || !ADDRESS.test(from) || !ADDRESS.test(to)
      || !Object.hasOwn(TIER_NAMES, tier) || !Number.isFinite(amountUsd)) return null;
  const ref = { tx: hash.toLowerCase(), logIndex: idx };
  const addresses = { from: from.toLowerCase(), to: to.toLowerCase() };
  const landing = resolveLanding({ ...addresses, ref }, registry, roles);
  return {
    type: 'beam', ref, block, at: blockTime ?? seenAt ?? now, ...addresses, tier, amount, amountRaw, amountUsd, estimated, symbol,
    landing, durationMs: BEAM_MS,
    reason: `${TIER_NAMES[tier]}（≥ ${CITY_WHALE_THRESHOLDS[tier]} USD）· ${landing.reason}`,
  };
}

const emptyWatch = start => ({ start, end: start == null ? null : start + WATCH_MS, actions: [], newWhales: [] });
const emptyTotals = () => ({ blue: 0, white: 0, gold: 0, amountUsd: 0 });
export const watchOrder = (a, b) => a.at - b.at || a.block - b.block || a.ref.logIndex - b.ref.logIndex;

function addWhales(track, action) {
  const { whales, candidates } = track;
  const { from, to, amountUsd, landing } = action;
  const added = [];
  for (const address of new Set([from, to])) {
    const known = whales.get(address);
    if (!known && whales.size >= MAX_WHALES) continue;
    const prior = known ?? candidates.get(address);
    const row = {
      address, count: (prior?.count ?? 0) + 1, amountUsd: (prior?.amountUsd ?? 0) + amountUsd,
      destinations: { ...prior?.destinations, [landing.place]: (prior?.destinations[landing.place] ?? 0) + 1 },
    };
    if (known) {
      whales.set(address, { ...known, ...row });
    } else if (prior) {
      const whale = { ...row, number: whales.size + 1, seed: hash32(address) };
      whales.set(address, whale);
      candidates.delete(address);
      if (whales.size === MAX_WHALES) candidates.clear();
      added.push(whale);
    } else {
      candidates.set(address, row);
    }
  }
  return added;
}

function mergePod(pairs, beam) {
  const { from, to, at } = beam;
  const pair = from + ':' + to;
  const members = [...(pairs.get(pair) ?? []).filter(member => at - member.at <= POD_MS && member.at <= at), beam];
  if (members.length < 3) {
    pairs.set(pair, members);
    return beam;
  }
  pairs.delete(pair);
  return { ...beam, type: 'pod', members, durationMs: 6_000, reason: beam.reason + ' · 同一付款方和收款方在 120 秒内连续 3 笔，合为鲸群' };
}

/** 用事件时间记录航海日志和鲸群，用显式时钟推进整点班次。 */
export function createLighthouseRules({ net } = {}) {
  const key = net?.key ?? 'mainnet';
  const registry = REGISTRY[key], roles = ROLES[key] ?? {};
  const initialState = {
    watch: emptyWatch(null), totals: emptyTotals(), recentActions: [], seen: new Set(),
    whales: new Map(), candidates: new Map(), pairs: new Map(),
  };

  function reduce(state = initialState, { events, now }) {
    const start = Math.max(state.watch.start ?? -Infinity, Math.floor(now / WATCH_MS) * WATCH_MS);
    const current = state.watch.start === start;
    const watch = current ? state.watch : emptyWatch(start);
    const totals = current ? { ...state.totals } : emptyTotals();
    const seen = new Set(state.seen);
    const whales = new Map(state.whales), candidates = new Map(state.candidates), pairs = new Map(state.pairs);
    const actions = [], recorded = [], inWatch = [], newWhales = [];
    const beams = events.filter(event => event.kind === 'whale')
      .map(event => toBeam(event, now, registry, roles)).filter(Boolean).sort(watchOrder);
    for (const beam of beams) {
      const key = beam.ref.tx + ':' + beam.ref.logIndex;
      if (seen.has(key)) continue;
      seen.add(key);
      const added = addWhales({ whales, candidates }, beam);
      const action = mergePod(pairs, beam);
      actions.push(action);
      recorded.push(action);
      if (beam.at < start || beam.at >= watch.end) continue;
      inWatch.push(beam);
      newWhales.push(...added);
      totals[beam.tier]++;
      totals.amountUsd += beam.amountUsd;
    }
    for (const [key, members] of pairs) {
      if (now - members.at(-1).at > POD_MS) pairs.delete(key);
    }

    return { actions, state: {
      watch: { ...watch, actions: [...watch.actions, ...inWatch], newWhales: [...watch.newWhales, ...newWhales] },
      totals, recentActions: [...state.recentActions, ...recorded].sort(watchOrder).slice(-3000),
      seen, whales, candidates, pairs,
    } };
  }
  return { initialState, reduce };
}
