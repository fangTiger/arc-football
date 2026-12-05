const kinds = {
  'usdc.transfer': 'stadium', 'fx.settle': 'fx', 'eurc.transfer': 'fx',
  mint: 'mint', burn: 'mint', x402: 'vending', whale: 'lighthouse', bridge: 'bridge',
};
const zones = {
  center: ['stadium'], finance: ['fx', 'mint'], harbor: ['lighthouse'],
  market: ['vending'], civic: [],
};
const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;
export const placeForKind = kind => Object.hasOwn(kinds, kind) ? kinds[kind] : null;

export function districtHeat(heat) {
  const places = {};
  for (const id of Object.values(kinds)) {
    const ratios = Object.keys(kinds).filter(kind => kinds[kind] === id)
      .map(kind => heat[kind]?.ratio).filter(Number.isFinite);
    if (ratios.length) places[id] = average(ratios);
  }
  const districts = Object.fromEntries(Object.entries(zones).map(([id, ids]) => {
    const ratios = ids.map(place => places[place]).filter(Number.isFinite);
    return [id, ratios.length ? average(ratios) : 1];
  }));
  return { places, districts };
}

export const occupancy = ratio => .3 + .3 * Math.min(1, Math.max(0, (ratio - .5) / 1.5));
export const signLevel = ratio => Math.max(0, Math.min(4, Math.floor(ratio * 2)));
export const admitPoint = (id, now, last, count) => Boolean(id && count < 120 && now - (last[id] ?? -Infinity) >= 300);

const priority = ({ kind, payload }) => kind === 'goal' ? 3 : kind === 'fx.settle' ? 2 :
  kind === 'whale' && (payload?.amountUsd ?? payload?.amount) >= 1e6 ? 1 : 0;

export function enqueueHalo(queue, event) {
  return priority(event) ? [...queue, event].sort((a, b) => priority(b) - priority(a)).slice(0, 12) : queue;
}

export function takeHalo(queue, now, last, tv = false) {
  return queue.length && now - last >= (tv ? 6000 : 10000)
    ? { event: queue[0], queue: queue.slice(1) } : { event: null, queue };
}

export function hoverNumbers(id, { heat = {}, feed, settle, settleAt } = {}, now = 0) {
  if (id === 'fx' && Number.isFinite(settle?.rate) && settle.rate > 0)
    return { rate: settle.rate, minutes: Number.isFinite(settleAt) ? Math.floor(Math.max(0, now - settleAt) / 60000) : null };
  if (id === 'clock') return feed?.head ? { head: feed.head } : null;
  const entries = Object.keys(kinds).filter(kind => placeForKind(kind) === id && Number.isFinite(heat[kind]?.rate));
  return entries.length ? Object.fromEntries(entries.map(kind => [kind, heat[kind].rate]))
    : id === 'bridge' && feed?.lastBlock ? { bridge: 0 } : null;
}

export function fogLevel(ratios) {
  if (!Array.isArray(ratios) || ratios.length !== 10 || ratios.some(x => !Number.isFinite(x) || x < 0 || x > 1)) return null;
  const ratio = average(ratios);
  return ratio < .5 ? 0 : ratio <= .8 + Number.EPSILON ? 1 : 2;
}
