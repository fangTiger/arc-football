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

function retryDelay(response, now, fallback) {
  const header = response.headers.get('Retry-After')?.trim();
  if (!header) return fallback;
  const ms = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - now();
  return Number.isFinite(ms) ? Math.max(1000, ms) : fallback;
}

function waitForRetry(ms, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}

export async function loadRecentCurve(net, { fetch = globalThis.fetch, now = Date.now, signal,
  timeoutMs = 15_000, totalTimeoutMs = 360_000, retryDelayMs = 35_000 } = {}) {
  if (net !== 'mainnet') return;
  try {
    return await withDeadline(totalTimeoutMs, async active => {
      for (;;) {
        const result = await withDeadline(timeoutMs, async requestSignal => {
          const response = await fetch('/api/recent?curve=', { signal: requestSignal });
          requestSignal.throwIfAborted();
          if (response.status === 503) {
            void response.body?.cancel().catch(() => {});
            return { wait: retryDelay(response, now, retryDelayMs) };
          }
          const data = await response.json().catch(() => undefined);
          requestSignal.throwIfAborted();
          if (data?.warming === true) return { wait: retryDelay(response, now, retryDelayMs) };
          if (response.ok) return { data };
        }, active).catch(error => {
          active.throwIfAborted();
          if (error.name === 'TimeoutError') return { wait: retryDelayMs };
          throw error;
        });
        if (result?.wait !== undefined) {
          await waitForRetry(Math.min(result.wait, totalTimeoutMs), active);
          continue;
        }
        const data = result?.data;
        const at = now();
        if (data?.version !== RECENT_VERSION || data.net !== net || data.scope !== 'curve'
            || typeof data.sampled !== 'boolean' || !fresh(data.generatedAt, at) || !fresh(data.toMs, at)
            || !timeValue(data.fromMs) || data.toMs - data.fromMs !== RECENT_CURVE_MINUTES * RECENT_MINUTE_MS
            || !Array.isArray(data.minutes) || data.minutes.length !== RECENT_CURVE_MINUTES
            || !data.minutes.every((minute, i) => validMinute(minute, data.fromMs + i * RECENT_MINUTE_MS, i === data.minutes.length - 1))) return;
        return data;
      }
    }, signal);
  } catch { return undefined; }
}
