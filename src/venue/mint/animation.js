const LIMIT = 12;
const INTERVAL = .6;

export function createActionQueue() {
  const pending = [];
  let last = -Infinity;
  return {
    get size() { return pending.length; },
    clear() { pending.length = 0; last = -Infinity; },
    add(actions, onMerge) {
      for (const action of actions) {
        if (action.animate === false) continue;
        if (pending.length < LIMIT) {
          pending.push(action);
          continue;
        }
        const tail = pending.at(-1);
        const combined = (tail.combined ?? 1) + 1;
        const parts = tail.parts ?? new Map([[tail.symbol + tail.type, tail]]);
        const key = action.symbol + action.type;
        const part = parts.get(key);
        if (!part) parts.set(key, action);
        else if (part.type === 'press') {
          const added = Math.min(action.coins, 20 - part.coins);
          const coinRuns = part.coinRuns ?? [part];
          parts.set(key, {
            ...part, coins: part.coins + added,
            coinRuns: added > 0 ? [...coinRuns, { ...action, coins: added }] : coinRuns,
          });
        } else if (action.flame > part.flame) parts.set(key, action);
        const group = tail.group ?? { actions: [tail] };
        group.actions.push(action);
        const formula = tail.formula ?? tail.reason;
        pending[LIMIT - 1] = {
          ...parts.get(tail.symbol + tail.type), group, combined, parts, formula,
          reason: formula + ' · ' + `连冲合并 ${combined} 个动作`,
        };
        onMerge?.(tail, action, group);
      }
    },
    next(now) {
      if (!pending.length || now < last + INTERVAL) return;
      last = now;
      return pending.shift();
    },
  };
}

export function advanceCoinBelt(coin, wantedLane, exits, distance) {
  if (coin.lane) {
    coin.depth += distance;
    return;
  }
  const exit = exits[wantedLane];
  const remaining = Math.abs(exit - coin.x);
  if (distance < remaining) {
    coin.x += Math.sign(exit - coin.x) * distance;
    return;
  }
  coin.x = exit;
  coin.depth = distance - remaining;
  coin.lane = wantedLane;
}
