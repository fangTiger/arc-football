import { bus } from '../../bus.js';
import { loadVenueSnapshot } from '../../chain/recent-snapshot.js';
import { rpc } from '../../chain/rpc.js';
import { getNetworkBucket } from '../../city/budget.js';
import { lang } from '../../i18n.js';
import { launchpadDay } from '../../venue/launchpad/daily-count.js';
import { parseHeader } from '../../venue/council/source.js';

const hour = 3_600_000;
const maxRows = 30_000;
const copy = (zh, en) => lang() === 'zh' ? zh : en;
const idOf = event => (event.hash ?? event.ref?.tx) + ':' + (event.idx ?? event.ref?.logIndex);
const number = value => value.toLocaleString(lang(), { maximumFractionDigits: 6 });

export function createClockData({ net, readouts, signal }) {
  const transfers = new Map(), snapshots = new Map(), requested = new Map(), pending = new Map();
  const anchors = new Map();
  let pruneAt = 0;
  const off = bus.on('city:events', ({ raw = [], compound = [] }) => {
    const wall = Date.now();
    const kinds = new Map(compound.map(event => [event.hash, event.kind]));
    for (const event of raw) {
      if (Number.isSafeInteger(event.block) && Number.isFinite(event.blockTime)) {
        anchors.set(event.block, event.blockTime);
        if (anchors.size > 1200) anchors.delete(anchors.keys().next().value);
      }
      if (event.kind !== 'usdc.transfer' || !event.hash || !Number.isFinite(event.payload?.amount)) continue;
      const row = { ...event, at: event.blockTime ?? wall, color: kinds.get(event.hash) ?? 'transfer' };
      transfers.set(idOf(event), row);
    }
    if (wall >= pruneAt || transfers.size > maxRows) {
      pruneAt = wall + 10_000;
      for (const [key, row] of transfers) if (row.at < wall - 2 * hour || transfers.size > maxRows) transfers.delete(key);
    }
  });

  function snapshot(place) {
    if (Date.now() < (requested.get(place) ?? 0)) return snapshots.get(place);
    requested.set(place, Date.now() + 20_000);
    const load = loadVenueSnapshot(net.key, place, { waitForPrefetch: true, allowSingle: false, signal })
      .then(data => { if (data && !signal.aborted) snapshots.set(place, data); })
      .catch(() => {})
      .finally(() => pending.delete(place));
    pending.set(place, load);
    return snapshots.get(place);
  }

  function observed(from, to, limit = maxRows) {
    const rows = new Map();
    for (const [key, event] of transfers) {
      if (event.at >= from && event.at < to) rows.set(key, event);
    }
    for (const event of snapshot('lighthouse')?.events ?? []) {
      if (event.payload?.symbol !== 'USDC' || !(event.blockTime >= from && event.blockTime < to)) continue;
      const key = idOf(event);
      if (!rows.has(key)) rows.set(key, { ...event, at: event.blockTime, color: 'whale' });
    }
    return [...rows.values()].slice(0, limit);
  }

  function launches(at) {
    const day = new Date(at).setHours(0, 0, 0, 0);
    const daily = launchpadDay(net.key, day);
    const recent = snapshot('launchpad');
    if (daily && daily.at <= at && (daily.complete || !recent || daily.at >= recent.coverage.toMs)) {
      // 发射台日读数和短快照可能重叠，仅补入日读数之后的发射。
      const extra = recent?.events.filter(event => event.kind === 'launch' && event.at > daily.at && event.at <= at) ?? [];
      return { count: daily.count + new Set(extra.map(event => event.address)).size, daily: true, complete: daily.complete };
    }
    if (!recent || recent.coverage.fromMs > at || recent.coverage.toMs < day) return;
    const rows = recent.events.filter(event => event.kind === 'launch' && event.at >= day && event.at <= at);
    return { count: new Set(rows.map(event => event.address)).size, daily: false };
  }

  function metric(place, day) {
    const { feed, status, settle, samples } = readouts();
    const wall = Date.now();
    if (place === 'clock' && feed?.head > 0) return copy('当前链头', 'Current chain head') + ' · #' + number(feed.head);
    if (place === 'stadium' && day === 24) {
      const current = observed(wall - 10 * 60_000, wall);
      if (current.length) return copy('近 10 分钟已观测最大转账', 'Largest observed transfer in 10 minutes') +
        ' · ' + number(Math.max(...current.map(event => event.payload.amount))) + ' USDC';
    }
    if (place === 'stadium' && feed?.lastBlock && Number.isFinite(feed.window?.count)) {
      return copy('城市总线近期观测转账', 'Recent transfers observed by the city feed') + ' · ' + number(feed.window.count);
    }
    if (place === 'fx' && Number.isFinite(settle?.rate)) return copy('城市总线最新成交汇率', 'Latest settlement rate from the city feed') +
      ' · ' + number(settle.rate) + ' USDC/EURC';
    if (place === 'launchpad') {
      const launch = launches(wall);
      if (launch) return (launch.daily ? copy('发射台今日已观测发射', 'Launches observed today at the Launchpad')
        : copy('近期快照中的今日发射', 'Today’s launches in the recent snapshot')) + ' · ' + number(launch.count);
    }
    const sample = samples?.[place];
    if (place === 'lending' && Number.isFinite(sample?.utilization)) {
      return copy('城市抽样利用率', 'Utilization sampled by the city') + ' · ' + number(sample.utilization * 100) + '%';
    }
    if (sample?.sampled && Number.isFinite(sample.count) && Number.isFinite(sample.blocks)) {
      return copy(`城市抽样 · 近 ${number(sample.blocks)} 块内 ${number(sample.count)} 条相关事件`,
        `City sample · ${number(sample.count)} related events in ${number(sample.blocks)} blocks`);
    }
    const recent = snapshot(place);
    if (recent?.coverage.toMs >= wall - hour) {
      const { fromMs, toMs } = recent.coverage;
      const events = recent.events.filter(event => (event.blockTime ?? event.at) >= wall - hour);
      return copy('近期快照活动', 'Activity in recent snapshot') + ' · ' + number(events.length) +
        ' · ' + new Date(Math.max(fromMs, wall - hour)).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' }) +
        '–' + new Date(toMs).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' });
    }
    const kind = { mint: 'mint', vault: 'vault', bridge: 'bridge', vending: 'x402' }[place];
    if (kind && Number.isFinite(status?.counts?.[kind])) return copy('本页城市总线累计事件', 'Events observed by this page’s city feed') +
      ' · ' + number(status.counts[kind]);
  }

  return {
    snapshot, observed, launches, metric,
    ready(...places) {
      for (const place of places) snapshot(place);
      return Promise.all(places.map(place => pending.get(place)));
    },
    anchor(at) {
      let best, distance = 15 * 60_000;
      function offer(height, time) {
        const delta = Math.abs(at - time);
        if (Number.isSafeInteger(height) && delta < distance) { best = { height, at: time }; distance = delta; }
      }
      for (const [height, time] of anchors) offer(height, time);
      for (const event of snapshots.get('lighthouse')?.events ?? []) offer(event.block, event.blockTime);
      return best;
    },
    dispose: off,
    header: height => readClockHeader(net, signal, height),
  };
}

export async function readClockHeader(net, signal, height) {
  const tag = '0x' + height.toString(16);
  await getNetworkBucket(net.key).acquire('ambient', signal);
  const result = await rpc(net.rpc, 'eth_getBlockByNumber', [tag, false], 5000,
    undefined, 120_000, signal, { singleAttempt: true, immutable: true });
  const block = parseHeader(result);
  if (block?.height === height) return { ...block, hash: result.hash };
}
