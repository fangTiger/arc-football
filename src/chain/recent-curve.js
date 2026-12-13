import { withDeadline } from './deadline.js';
import { RECENT_CURVE_KINDS, RECENT_CURVE_MINUTES, RECENT_CURVE_VENUES, RECENT_MAX_AGE,
  RECENT_MINUTE_MS, RECENT_VERSION } from './recent-contract.js';

const timeValue = value => Number.isSafeInteger(value) && value >= 0;
const fresh = (value, now) => timeValue(value) && value <= now + 10_000 && now - value <= RECENT_MAX_AGE;

function validMinute(minute, start, last) {
  if (!minute?.counts || !Array.isArray(minute.events) || minute.events.length > 2) return false;
  return Object.entries(minute.counts).every(([place, count]) => RECENT_CURVE_VENUES.includes(place)
      && timeValue(count) && count <= 65535)
    && minute.events.every(event => event && Object.keys(event).length === 5
      && RECENT_CURVE_VENUES.includes(event.place) && RECENT_CURVE_KINDS.includes(event.kind)
      && (event.tier === 'major' || event.tier === 'medium') && timeValue(event.at)
      && event.at >= start && event.at < start + RECENT_MINUTE_MS + Number(last)
      && Number.isFinite(event.amount) && event.amount >= 0 && event.amount <= 1e15);
}

export async function loadRecentCurve(net, { fetch = globalThis.fetch, now = Date.now, signal, timeoutMs = 250_000 } = {}) {
  if (net !== 'mainnet') return;
  try {
    return await withDeadline(timeoutMs, async active => {
      const response = await fetch('/api/recent?curve=', { signal: active });
      if (!response.ok) return;
      const data = await response.json();
      active.throwIfAborted();
      const at = now();
      if (data?.version !== RECENT_VERSION || data.net !== net || data.scope !== 'curve'
          || typeof data.sampled !== 'boolean' || !fresh(data.generatedAt, at) || !fresh(data.toMs, at)
          || !timeValue(data.fromMs) || data.toMs - data.fromMs !== RECENT_CURVE_MINUTES * RECENT_MINUTE_MS
          || !Array.isArray(data.minutes) || data.minutes.length !== RECENT_CURVE_MINUTES
          || !data.minutes.every((minute, i) => validMinute(minute, data.fromMs + i * RECENT_MINUTE_MS, i === data.minutes.length - 1))) return;
      return data;
    }, signal);
  } catch { return undefined; }
}
