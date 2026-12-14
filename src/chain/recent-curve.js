import { waitForDelay, withDeadline } from './deadline.js';
import { RECENT_CURVE_KINDS, RECENT_CURVE_MINUTES, RECENT_CURVE_VENUES, RECENT_DISPLAY_MAX_AGE,
  RECENT_MINUTE_MS, RECENT_REFRESH_AGE_MS, RECENT_REFRESH_DELAY_MS, RECENT_VERSION } from './recent-contract.js';

const timeValue = value => Number.isSafeInteger(value) && value >= 0;
const available = (value, now) => timeValue(value) && value <= now + 10_000 && now - value <= RECENT_DISPLAY_MAX_AGE;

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

function validCurve(data, net, now) {
  return data?.version === RECENT_VERSION && data.net === net && data.scope === 'curve'
    && typeof data.sampled === 'boolean' && available(data.generatedAt, now) && available(data.toMs, now)
    && timeValue(data.fromMs) && data.toMs - data.fromMs === RECENT_CURVE_MINUTES * RECENT_MINUTE_MS
    && data.toMs <= data.generatedAt + 10_000
    && Array.isArray(data.minutes) && data.minutes.length === RECENT_CURVE_MINUTES
    && data.minutes.every((minute, i) => validMinute(minute, data.fromMs + i * RECENT_MINUTE_MS, i === data.minutes.length - 1));
}

async function readCurve(fetch, now, retryDelayMs, signal, latest = false) {
  const response = await fetch(latest ? '/api/recent?curve=latest' : '/api/recent?curve=', { signal });
  signal.throwIfAborted();
  if (response.status === 503) {
    void response.body?.cancel().catch(() => {});
    return { wait: retryDelay(response, now, retryDelayMs) };
  }
  const data = await response.json().catch(() => undefined);
  signal.throwIfAborted();
  if (data?.warming === true) return { wait: retryDelay(response, now, retryDelayMs) };
  if (response.ok) return { data };
}

export async function loadRecentCurve(net, { fetch = globalThis.fetch, now = Date.now, signal,
  timeoutMs = 15_000, totalTimeoutMs = 360_000, retryDelayMs = 35_000 } = {}) {
  if (net !== 'mainnet') return;
  try {
    return await withDeadline(totalTimeoutMs, async active => {
      for (;;) {
        const result = await withDeadline(timeoutMs, requestSignal => readCurve(fetch, now, retryDelayMs, requestSignal), active)
          .catch(error => {
            active.throwIfAborted();
            if (error.name === 'TimeoutError') return { wait: retryDelayMs };
            throw error;
          });
        if (result?.wait !== undefined) {
          await waitForDelay(Math.min(result.wait, totalTimeoutMs), active);
          continue;
        }
        const data = result?.data;
        return validCurve(data, net, now()) ? data : undefined;
      }
    }, signal);
  } catch { return undefined; }
}

export async function refreshRecentCurve(net, previous, { fetch = globalThis.fetch, now = Date.now, signal,
  timeoutMs = 15_000, refreshDelayMs = RECENT_REFRESH_DELAY_MS } = {}) {
  if (net !== 'mainnet' || now() - Math.min(previous.generatedAt, previous.toMs) <= RECENT_REFRESH_AGE_MS) return;
  try {
    await waitForDelay(refreshDelayMs, signal);
    const result = await withDeadline(timeoutMs, active => readCurve(fetch, now, 0, active, true), signal);
    const data = result?.data;
    if (validCurve(data, net, now()) && data.toMs > previous.toMs) return data;
  } catch { return undefined; }
}
