import { seasonPhase, seasonWindow, twelfthDay } from '../calendar.js';

export function daysMoment(date) {
  const phase = seasonPhase(date), hour = date.getHours();
  return {
    advent: phase === 'advent' || phase === 'solstice' || phase === 'christmas-eve',
    eve: phase === 'christmas-eve',
    tracking: phase === 'christmas-eve' && hour >= 18,
    christmas: phase === 'christmas',
    morning: phase === 'christmas' && hour < 6,
    boxing: phase === 'boxing-day',
    newYear: phase === 'new-years-day',
    twelve: phase === 'epiphany' ? 12 : twelfthDay(date),
    farewell: phase === 'twelfth-night' && hour >= 18,
    epiphany: phase === 'epiphany',
  };
}

export const transferRef = event => {
  const hash = event.hash ?? event.ref?.tx, index = event.idx ?? event.ref?.logIndex;
  return hash && Number.isSafeInteger(index) ? hash.toLowerCase() + ':' + index : undefined;
};

export function createEveObservations() {
  const records = new Map();
  let year, total = 0n, latest = 0;
  function bounds(date) {
    const season = seasonWindow(date).year;
    if (season !== year) { year = season; records.clear(); total = 0n; latest = 0; }
    return [+new Date(year, 11, 24, 18), +new Date(year, 11, 25)];
  }
  function ingest(events, date, snapshot) {
    const [start, end] = bounds(date);
    for (const event of events) {
      const { payload, kind } = event;
      const at = event.blockTime ?? event.at;
      const id = transferRef(event);
      if ((kind !== 'usdc.transfer' && kind !== 'whale') || kind === 'whale' && payload?.symbol !== 'USDC' ||
          !id || !Number.isFinite(at) || at < start || at >= end || at > +date ||
          snapshot && at < +date - 3_600_000 || records.has(id)) continue;
      const raw = payload?.amountRaw;
      if (typeof raw !== 'bigint' || raw <= 0n) continue;
      records.set(id, { ...event, id, at });
      total += raw;
      latest = Math.max(latest, at);
    }
  }
  return {
    live: (events, date) => ingest(events, date, false),
    snapshot: (events, date) => ingest(events, date, true),
    read(date) {
      bounds(date);
      if (+date >= latest) return { count: records.size, total, records: records.values() };
      const through = [...records.values()].filter(event => event.at <= +date);
      return { count: through.length, total: through.reduce((sum, row) => sum + row.payload.amountRaw, 0n), records: through.values() };
    },
  };
}
