const MINUTE = 60_000;
const idleAfter = { fx: 10, vending: 2, bridge: 5, lending: 10, workshop: 10 };

export const elapsedMinutes = (now, since) => Math.max(0, Math.floor((now - since) / MINUTE));

export function quietLine({ now, periodCount, lastEventAt, observedSince, knownWindow }) {
  if (periodCount > 0) return [];
  const lastKnown = Number.isFinite(lastEventAt);
  const n = elapsedMinutes(now, lastKnown ? lastEventAt : observedSince);
  // 不足 1 分钟时不写“0 分钟”，改用“刚开始观察”“不到 1 分钟”。
  const key = lastKnown ? 'venueQuietLast' : 'venueQuietObserved';
  const lines = [{ key: n ? key : key + 'Now', params: { n } }];
  // 仅当覆盖结束时间仍在当前这一分钟内，才把该窗口描述为“近 N 分钟”。
  if (knownWindow?.count > 0 && knownWindow.until <= now && now - knownWindow.until < MINUTE) {
    const n = elapsedMinutes(knownWindow.until, knownWindow.since);
    if (n > 0) lines.push({ key: 'venueQuietWindow', params: { n, count: knownWindow.count } });
  }
  return lines;
}

export function venueIdle(id, { now, periodCount, lastEventAt, lastLiveAt, observedSince }) {
  if (id === 'lighthouse') return !periodCount && !(now - lastLiveAt < MINUTE);
  return Object.hasOwn(idleAfter, id) &&
    now - Math.max(lastEventAt ?? observedSince, lastLiveAt ?? -Infinity) > idleAfter[id] * MINUTE;
}
