import { recordRewindSnapshot } from '../world/rewind-source.js';

// 已有室内快照的少量摘要，首次进入地图前加载的快照也可读取。
const recent = new Map(), observations = new Map();
const kinds = { launchpad: 'launch', exchange: 'listing', apartments: 'deploy' };
const maxAge = 600_000;
const amountScopes = new Set(['mint', 'bridge', 'lighthouse', 'vault', 'vending']);

export function rememberCityActivity(snapshot) {
  const { scope, events } = snapshot;
  recordRewindSnapshot(snapshot);
  if (amountScopes.has(scope)) observations.set(scope, events);

  const kind = kinds[scope];
  let newest = null;
  for (const event of events) {
    if (kind && event.kind === kind && Number.isFinite(event.at) && event.at > (newest?.at ?? -Infinity)) newest = event;
  }
  if (newest && newest.at > (recent.get(scope)?.at ?? -Infinity)) {
    recent.set(scope, { at: newest.at, entry: { place: scope, kind: 'recent.' + kind } });
  }
}

export function recentCityActivity(id, now) {
  const record = recent.get(id);
  if (record && now - record.at >= 0 && now - record.at < maxAge) return record;
  return null;
}

export function recentCityObservations() {
  return [...observations.values()].flat();
}
