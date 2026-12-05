import { CITY_BASELINE } from '../config.js';

const WINDOW_MS = 60_000;
const WARMUP_MS = 5 * WINDOW_MS;
const HALF_LIFE_MS = 30 * WINDOW_MS;

/** 用调用方提供的本轮时间更新热度，事件时间取轮询观测时刻。 */
export function updateHeat(state, events, now, seeds = CITY_BASELINE) {
  const startedAt = state?.startedAt ?? now;
  const since = startedAt + WARMUP_MS;
  const dt = Math.max(0, now - Math.max(since, state?.updatedAt ?? now));
  const weight = 1 - 2 ** (-dt / HALF_LIFE_MS);
  const counts = new Map();
  for (const { kind } of events) counts.set(kind, (counts.get(kind) ?? 0) + 1);

  const kinds = new Set([...Object.keys(seeds), ...Object.keys(state?.kinds ?? {}), ...counts.keys()]);
  const entries = [];
  const snapshot = [];
  for (const kind of kinds) {
    const previous = state?.kinds[kind];
    const samples = (previous?.samples ?? []).filter(([at]) => at >= now - WINDOW_MS);
    const count = counts.get(kind);
    if (count) samples.push([now, count]);

    // 页面打开不足 60 秒时窗口还没攒满，按已观测时长折算成每分钟速率（至少按 15 秒算，避免开头几秒噪声过大）。
    const observed = Math.min(WINDOW_MS, Math.max(15_000, now - startedAt));
    const rate = samples.reduce((sum, [, n]) => sum + n, 0) * WINDOW_MS / observed;
    const before = previous?.baseline ?? seeds[kind] ?? 0;
    const baseline = before + weight * (rate - before);
    const lastAt = count ? now : previous?.lastAt ?? null;
    const ratio = baseline > 0 ? rate / baseline : 0;
    entries.push([kind, { samples, baseline, lastAt }]);
    snapshot.push([kind, { rate, baseline, ratio, lastAt }]);
  }
  return {
    state: { startedAt, updatedAt: now, kinds: Object.fromEntries(entries) },
    heat: Object.fromEntries(snapshot),
  };
}
