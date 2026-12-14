import { loadRecentCurve, refreshRecentCurve } from '../chain/recent-curve.js';
import { RECENT_CURVE_VENUES, RECENT_MINUTE_MS } from '../chain/recent-contract.js';

function replayEntry({ place, kind: type, tier, amount, at }) {
  const [kind, variant] = type.split(':');
  const payload = { amount, symbol: variant === 'EURC' ? 'EURC' : 'USDC' };
  if (kind === 'bridge') payload.direction = variant;
  if (kind === 'vault') Object.assign(payload, { type: variant, usdc: true, value: amount * 1e6 });
  return { at, entry: { place, kind, tier, payload } };
}

function signature({ at, entry: { place, kind, payload } }) {
  const amount = kind === 'vault' ? payload?.value / 1e6 : payload?.amount;
  if (Number.isFinite(amount)) {
    return [Math.floor(at / 1000), place, kind, payload.direction ?? payload.type ?? '', Math.round(amount * 100)].join(':');
  }
}

export function createCurvePlayback({ fromMs, toMs, minutes }) {
  const places = RECENT_CURVE_VENUES, width = places.length;
  const values = new Uint16Array(minutes.length * width);
  const events = minutes.flatMap(({ counts, events }, minute) => {
    places.forEach((place, i) => { values[minute * width + i] = counts[place] ?? 0; });
    return events.map(replayEntry);
  });

  return {
    fromMs, toMs, byteLength: values.byteLength,
    history() {
      // 冻结已打开的旧时间轴，后台更新仅影响下一次打开。
      const { counts, entries } = this;
      return {
        bounds: () => ({ from: fromMs, to: toMs }),
        counts: at => counts(at, {}),
        entries({ from, to }) {
          const rows = [];
          entries(rows, from, to);
          return rows;
        },
      };
    },
    counts(at, result) {
      if (at < fromMs || at >= toMs) return result;
      const minute = Math.floor((at - fromMs) / RECENT_MINUTE_MS);
      const second = Math.floor((at - fromMs) / 1000) % 60;
      // 整数分摊保持分钟总数，曲线覆盖范围内不叠加本地计数。
      for (let i = 0; i < width; i++) {
        const count = values[minute * width + i];
        const portion = Math.floor(count * (second + 1) / 60) - Math.floor(count * second / 60);
        if (portion) result[places[i]] = portion;
        else delete result[places[i]];
      }
      return result;
    },
    entries(rows, from, to) {
      const matches = new Map();
      // 曲线不包含交易引用。同秒、同场所、同类型及同金额的精确本地事件优先保留其演出数据。
      for (const row of rows) {
        const key = row.entry.precise && signature(row);
        if (key && !matches.has(key)) matches.set(key, row);
      }
      for (const row of events) {
        if (row.at < from || row.at > to) continue;
        const key = signature(row), local = matches.get(key);
        if (local) {
          if (row.entry.tier === 'major') local.entry.tier = 'major';
          matches.delete(key);
        } else rows.push(row);
      }
    },
  };
}

export async function warmRewindCurve(recording, net, signal) {
  const curve = await loadRecentCurve(net, { signal });
  if (!curve || signal?.aborted) return;
  recording.warmCurve(createCurvePlayback(curve));
  void refreshRecentCurve(net, curve, { signal }).then(updated => {
    if (updated && !signal?.aborted) recording.warmCurve(createCurvePlayback(updated));
  });
}
