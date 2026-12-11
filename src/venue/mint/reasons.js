export function classifyReason(kind, logs, roles) {
  const groups = { cctp: [], gateway: [] };
  for (const log of logs ?? []) {
    if (typeof log?.address !== 'string' || log.removed) continue;
    const address = log.address.toLowerCase();
    const role = roles[address]?.role;
    if (!Object.hasOwn(groups, role)) continue;
    const value = log.logIndex;
    const logIndex = typeof value === 'string' && /^0x[0-9a-f]+$/i.test(value) ? Number(value) : value;
    if (Number.isSafeInteger(logIndex) && logIndex >= 0) groups[role].push({ role, address, logIndex });
  }
  const role = groups.cctp.length ? 'cctp' : groups.gateway.length ? 'gateway' : null;
  if (!role) return { reason: 'other', evidence: [] };
  return { reason: role + (kind === 'burn' || kind.endsWith('.burn') ? '-out' : '-in'), evidence: groups[role] };
}

export const reasonKey = ({ ref }) => ref.tx + ':' + ref.logIndex;
export const mintLane = reason => reason?.startsWith('cctp-') ? 'bridge' : reason?.startsWith('gateway-') ? 'vault' : 'other';

/** 定位已排队的动作时优先读取最新判定。 */
export function reasonForAction(action, state) {
  return state?.reasonUpdates?.get(reasonKey(action)) ??
    { reason: action.supplyReason, evidence: action.supplyEvidence ?? [] };
}
