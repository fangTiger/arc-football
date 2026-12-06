import { formatSummaryAmount } from '../amount.js';
import { createPeriod } from '../period.js';
import { BRIDGE_PERIOD_MS } from './config.js';
import { SAME_CHAIN } from './traffic.js';
import { bridgeRoutes, bridgeTotals } from './rules.js';

export function summarizeBridgePeriod(period) {
  const actions = [...period?.actions ?? []];
  const routes = bridgeRoutes(actions);
  const totals = bridgeTotals(actions, period?.lanes ?? []);
  const vehicles = { truck: 0, sports: 0, van: 0 };
  const minutes = new Map();
  for (const action of actions) {
    vehicles[action.vehicle]++;
    const minute = Math.floor(action.at / 60_000) * 60_000;
    minutes.set(minute, (minutes.get(minute) ?? 0) + 1);
  }
  const vehicleShare = Object.fromEntries(Object.entries(vehicles).map(([kind, count]) => [
    kind, actions.length ? count / actions.length : 0,
  ]));
  const busiest = [...minutes].sort(([a, n], [b, m]) => m - n || a - b)[0];
  const largest = direction => actions.filter(action => action.direction === direction && action.domain !== SAME_CHAIN)
    .sort((a, b) => a.amountRaw === b.amountRaw ? a.at - b.at || a.ref.logIndex - b.ref.logIndex
      : a.amountRaw > b.amountRaw ? -1 : 1).slice(0, 5);

  return { totals, routes, topIn: largest('in'), topOut: largest('out'), vehicles, vehicleShare,
    busiestMinute: busiest ? { start: busiest[0], trips: busiest[1] } : null };
}

export function createBridgePeriod({ now, readState = () => undefined } = {}) {
  const cycle = createPeriod({ lengthMs: BRIDGE_PERIOD_MS, now, snapshot({ start }) {
    const period = readState()?.period;
    if (period?.start === start && period.actions.length) return period;
  } });
  const fill = snapshot => snapshot?.empty ? { ...snapshot, data: { actions: [], lanes: [] } } : snapshot;
  return {
    get current() { return cycle.current; },
    get history() { return cycle.history.map(fill); },
    roll: time => fill(cycle.roll(time)),
  };
}

/** 返回报表所需的完整数据，场所接入时由共用报告卡绘制与分享。 */
export function buildBridgeReport(snapshot, { lang = 'zh', net, url } = {}) {
  const zh = lang === 'zh';
  const { start, end, empty, data: period } = snapshot;
  const data = summarizeBridgePeriod(period);
  const blocks = (period?.actions ?? []).map(action => action.block).filter(Number.isSafeInteger);
  return {
    title: zh ? '通行时段报表' : 'Bridge traffic report',
    period: { start, end, empty }, net, data, eventCount: data.totals.trips,
    firstBlock: blocks.reduce((min, block) => Math.min(min ?? block, block), undefined),
    lastBlock: blocks.reduce((max, block) => Math.max(max ?? block, block), undefined),
    metrics: [[zh ? '进城额' : 'Inbound', data.totals.in], [zh ? '出城额' : 'Outbound', data.totals.out],
      [zh ? '净流入' : 'Net inflow', data.totals.net]].map(([label, value]) => ({ label, value: formatSummaryAmount(value, lang) + ' USDC' }))
      .concat({ label: zh ? '车次' : 'Trips', value: data.totals.trips.toLocaleString(lang) }),
    footer: { url: url ?? globalThis.location?.href, disclaimer: zh ? '非官方实验项目' : 'Unofficial experimental project' },
  };
}
