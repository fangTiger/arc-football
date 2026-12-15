const minuteMs = 60_000;
const thresholds = [.30, .75, .92];
const states = ['clear', 'wet', 'rain', 'storm'];
const hysteresis = .025;
const dwell = 90_000;
const transition = 30_000;
const bounds = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

export function percentileRank(value, sorted) {
  const lower = sorted.findIndex(sample => sample >= value);
  if (lower < 0) return 1;
  const upper = sorted.findIndex(sample => sample > value);
  return (lower + (upper < 0 ? sorted.length : upper)) / (2 * sorted.length);
}

export function decideWeather({ rank = .5, majorCount = 0, blockSeconds = 0, normalBlockSeconds = .55, disconnected }, previous) {
  const slow = previous === 'fog'
    ? Math.max(normalBlockSeconds * 1.55, normalBlockSeconds + .4)
    : Math.max(normalBlockSeconds * 2.3, normalBlockSeconds + .8);
  if (disconnected || blockSeconds > slow) return 'fog';
  if (majorCount >= 2) return 'storm';
  const prior = states.indexOf(previous);
  const index = thresholds.filter((threshold, i) => {
    const boundary = threshold + (prior > i ? -hysteresis : prior >= 0 ? hysteresis : 0);
    return i === 0 ? rank >= boundary : rank > boundary;
  }).length;
  return states[index];
}

export function advanceWeather(current, at, signals) {
  if (current && at - current.since < dwell) return current;
  const state = decideWeather(signals, current?.state);
  return state === current?.state ? current : { state, from: current?.state, since: at };
}

// 道路湿度是相对既有街面高光的变化。零值可恢复原有画面。
const styles = {
  clear: { sky: .13, wetness: -.72, fog: -.16, stars: .62, bloom: -.045, rain: 0, ripples: 0, wind: 0, mist: 0 },
  wet: { sky: .015, wetness: .28, fog: .12, stars: .05, bloom: .035, rain: 0, ripples: 0, wind: 0, mist: 0 },
  rain: { sky: -.14, wetness: .94, fog: .38, stars: -.42, bloom: .074, rain: .59, ripples: .61, wind: .30, mist: .02 },
  storm: { sky: -.25, wetness: 1.25, fog: .65, stars: -.74, bloom: .093, rain: 1, ripples: 1, wind: .55, mist: .09 },
  fog: { sky: -.075, wetness: .2, fog: 2.15, stars: -.5, bloom: -.025, rain: 0, ripples: 0, wind: 0, mist: 1 },
};
const winterStyles = {
  clear: { snow: .012, gust: .09, frost: .12, cover: .04, sky: .085, wetness: -.44, stars: .72, fog: -.12 },
  wet: { snow: .16, gust: .15, frost: .15, cover: .06, sky: .015, wetness: -.16, stars: .16 },
  rain: { snow: .48, gust: .26, frost: .18, cover: .08, sky: -.06, wetness: .18, fog: .32, mist: .13, stars: -.3 },
  storm: { snow: .91, gust: .83, frost: .21, cover: .1, sky: -.19, wetness: .38, fog: 1.12, mist: .45, stars: -.68 },
  fog: { snow: .07, gust: .12, frost: .33, cover: .1, sky: -.06, wetness: -.1, fog: 2.03, mist: .92, stars: -.42 },
};
const neutral = Object.fromEntries([...Object.keys(styles.wet), 'snow', 'gust', 'frost', 'cover'].map(key => [key, 0]));
for (const style of Object.values(winterStyles)) {
  for (const key of Object.keys(neutral)) style[key] ??= 0;
}

export function isWeatherState(state) {
  return Object.hasOwn(styles, state);
}

export function weatherStyle({ state, from, since }, at, { enabled = true, low = false, reduced = false, winter = false } = {}) {
  if (!enabled) return { ...neutral, lightning: false, snowFlash: false };
  const blend = bounds((at - since) / transition, 0, 1);
  const table = winter ? winterStyles : styles;
  let style = table[state];
  if (from && blend < 1) {
    const m = blend * blend * (3 - 2 * blend);
    style = Object.fromEntries(Object.keys(neutral).map(key => [key, (table[from][key] ?? 0) * (1 - m) + (style[key] ?? 0) * m]));
  }
  if (winter) return { ...style, snow: reduced ? Math.min(.025, style.snow) : style.snow,
    gust: reduced ? 0 : style.gust, lightning: false, snowFlash: !reduced && state === 'storm' };
  if (low) return { ...neutral, sky: style.sky, wetness: style.wetness, lightning: false };
  if (reduced) return { ...style, fog: style.fog + style.rain * .68, mist: style.mist + style.rain * .34,
    rain: 0, ripples: 0, wind: 0, lightning: false };
  return { ...style, lightning: state === 'storm' };
}

export function lightningPoint(width, height, obstacles, random = Math.random) {
  const available = (x, y) => obstacles.every(rect => x * width + 25 < rect.left || x * width - 25 > rect.right
    || y * height + 17 < rect.top || y * height - 17 > rect.bottom);
  for (let i = 0; i < 12; i++) {
    const x = .28 + .44 * random(), y = .035 + .026 * random();
    if (available(x, y)) return { x, y };
  }
  for (const y of [.047, .073, .103]) {
    for (const x of [.33, .67, .42, .59]) if (available(x, y)) return { x, y };
  }
  return null;
}

const preferenceKey = 'arc-city-weather';
export function weatherPreference(storage = () => globalThis.localStorage) {
  let enabled = true;
  try { enabled = storage().getItem(preferenceKey) !== '0'; } catch { /* 当前会话仍可切换。 */ }
  return {
    get enabled() { return enabled; },
    toggle() {
      enabled = !enabled;
      try { storage().setItem(preferenceKey, enabled ? '1' : '0'); } catch { /* 当前会话仍保留偏好。 */ }
      return enabled;
    },
  };
}

export function recentMajors(rows, at) {
  let count = 0;
  const known = new Set();
  for (const { at: eventAt, entry } of rows) {
    if (entry.tier !== 'major' || eventAt < at - 3 * minuteMs || eventAt > at) continue;
    if (entry.ref) {
      if (known.has(entry.ref)) continue;
      known.add(entry.ref);
    }
    count++;
  }
  return count;
}

function totals(record, from, to) {
  const start = Math.floor(from / 1000) * 1000;
  let total = 0;
  for (let second = start; second < to; second += 1000) {
    for (const count of Object.values(record.counts(Math.max(from, second)))) total += count;
  }
  return total;
}

function history(record, from, to, rows) {
  const start = Math.ceil(from / minuteMs) * minuteMs;
  const minutes = new Map();
  for (let at = start; at + minuteMs <= to; at += minuteMs) {
    minutes.set(at, totals(record, at, at + minuteMs));
  }
  for (const { at, entry } of rows) {
    const bucket = Math.floor(at / minuteMs) * minuteMs;
    if (minutes.has(bucket)) minutes.set(bucket, minutes.get(bucket) + eventWeight(entry));
  }
  return minutes;
}

const eventWeight = entry => entry.tier === 'major' ? 9 : entry.tier === 'medium' ? 3 : 0;
const sortedValues = values => [...values].sort((a, b) => a - b);
const activityRank = (value, distribution) => distribution.length >= 5 ? percentileRank(value, distribution) : .5;

export function createWeatherReplay(record) {
  const { from, to } = record.bounds();
  const rows = record.entries({ from, to });
  const distribution = sortedValues(history(record, from, to, rows).values());
  const start = Math.floor(from / 1000) * 1000;
  const prefix = new Float64Array(Math.floor((to - start) / 1000) + 2);
  const ticks = new Set([from, to, ...rows.filter(row => row.entry.tier).map(row => row.at)]);
  // 秒桶的累计值用于拖动时向前取一分钟，事件阈值另外保留毫秒时间。
  for (let i = 0; i < prefix.length - 1; i++) {
    const at = Math.max(from, start + i * 1000);
    prefix[i + 1] = prefix[i];
    for (const count of Object.values(record.counts(at))) prefix[i + 1] += count;
    ticks.add(at);
  }
  const timeline = [];
  let current, add = 0, drop = 0, oldestMajor = 0, weight = 0;
  for (const at of sortedValues(ticks)) {
    while (add < rows.length && rows[add].at <= at) weight += eventWeight(rows[add++].entry);
    while (drop < add && rows[drop].at <= at - minuteMs) weight -= eventWeight(rows[drop++].entry);
    if (current && at - current.since < dwell) continue;
    const second = Math.floor((at - start) / 1000);
    const score = prefix[second + 1] - prefix[Math.max(0, second - 59)] + weight;
    const rank = activityRank(score, distribution);
    while (oldestMajor < add && rows[oldestMajor].at < at - 3 * minuteMs) oldestMajor++;
    const next = advanceWeather(current, at, { rank, majorCount: recentMajors(rows.slice(oldestMajor, add), at) });
    if (next !== current) timeline.push(current = next);
  }
  const lookup = at => timeline.findLast(change => change.since <= at) ?? timeline[0];
  return Object.assign(lookup, { timeline });
}

export function createLiveWeather(record) {
  const pulseMinutes = new Map();
  let current, distribution = [], historyKey;
  return ({ at, pulse, blockSeconds, disconnected }) => {
    const minute = Math.floor(at / minuteMs);
    const { from } = record.bounds();
    const rows = record.entries({ from: Math.max(from, at - 3 * minuteMs), to: at });
    const nextKey = minute + ':' + Math.ceil(from / minuteMs);
    if (nextKey !== historyKey) {
      historyKey = nextKey;
      distribution = sortedValues(history(record, Math.max(from, at - 60 * minuteMs), at, record.entries({ from, to: at })).values());
    }
    while (pulseMinutes.size && pulseMinutes.keys().next().value <= minute - 60) pulseMinutes.delete(pulseMinutes.keys().next().value);
    const previous = [...pulseMinutes].filter(([key]) => key < minute).map(([, sample]) => sample);
    const samples = current?.state === 'fog' ? previous.filter(sample => sample.blockSeconds <= 1.35) : previous;
    const blockSamples = sortedValues(samples.map(sample => sample.blockSeconds).filter(value => value > 0));
    const normalBlockSeconds = blockSamples.length >= 5 ? blockSamples[Math.floor(blockSamples.length / 2)] : undefined;
    if (!disconnected && (blockSeconds || pulse.some(Number.isFinite))) pulseMinutes.set(minute, { pulse, blockSeconds });
    const score = totals(record, Math.max(from, at - minuteMs), at) +
      rows.reduce((n, row) => row.at >= at - minuteMs ? n + eventWeight(row.entry) : n, 0);
    let rank = activityRank(score, distribution);
    const auxiliary = pulse.flatMap((value, i) => {
      const values = sortedValues(previous.map(sample => sample.pulse[i]).filter(Number.isFinite));
      return Number.isFinite(value) && values.length >= 5 ? [percentileRank(value, values)] : [];
    });
    if (auxiliary.length) {
      const weight = distribution.length >= 5 ? .18 : 1;
      rank = rank * (1 - weight) + weight * auxiliary.reduce((a, b) => a + b, 0) / auxiliary.length;
    }
    return current = advanceWeather(current, at, { rank, blockSeconds, normalBlockSeconds, disconnected, majorCount: recentMajors(rows, at) });
  };
}
