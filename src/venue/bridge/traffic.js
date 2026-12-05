export const SAME_CHAIN = 26;
export const BRIDGE_VEHICLE_LIMIT = 40;

// 前五条外链、其他链和本链使用各自的收费通道。
export function bridgeLane(lane, lanes) {
  const rank = lanes.indexOf(lane);
  return lane === SAME_CHAIN ? 6 : rank < 0 ? 5 : rank;
}

export function createBridgeTraffic(limit) {
  const active = [];
  let pending = [], head = 0;
  return {
    active,
    get queued() { return pending.length - head; },
    add(actions) {
      for (const action of actions) if (action.animate !== false) pending.push(action);
    },
    next() {
      if (active.length === limit || head === pending.length) return;
      const entry = { action: pending[head++] };
      active.push(entry);
      if (head === pending.length) { pending = []; head = 0; }
      else if (head >= 256) { pending = pending.slice(head); head = 0; }
      return entry;
    },
    clear() { active.length = 0; pending = []; head = 0; },
  };
}
