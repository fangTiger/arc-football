import './vending.css';
import { defineVenue } from '../define.js';
import { createRunnerCache, createVendingBackfill } from './config.js';
import { vendingHud } from './hud.js';
import { createVendingRules, PERIOD_MS, RANK_MS, queueSize } from './rules.js';
import { createInterior } from './scene.js';

export async function loadVending(net) {
  const id = 'vending';
  const runtime = {};
  const runners = createRunnerCache(net), readBackfill = createVendingBackfill();
  const venue = await defineVenue({
    id, desktopSnapshot: true, load: async () => ({ createInterior: context => createInterior({ ...context, runtime, runners }) }),
    rules: createVendingRules(), period: { lengthMs: PERIOD_MS, refreshMs: RANK_MS },
    history: { kinds: ['x402'] },
    backfill: (_, history, options) => readBackfill({ net, history, ...options }),
    hud: data => vendingHud(data, runtime, runners),
  })();
  const debug = (window.__debug ??= {});
  const other = debug.venue;
  debug.venue = name => {
    if (name !== id) return other?.(name);
    const { period, history, state, backfill, replayed } = venue.stats();
    return {
      period, receipts: history.map(({ start, end, data }) => ({ start, end, sales: data?.attempts ?? 0 })),
      totals: { sales: state.sales.length, revenue: state.sales.reduce((sum, { amount }) => sum + amount, 0),
        customers: new Set(state.sales.map(({ payer }) => payer)).size },
      assignment: state.assignment.slice(),
      machines: state.machines.map(({ payee, sales, recent, last }) => ({
        payee, sales: sales.length, queue: queueSize(recent, Date.now()), last: last?.ref,
      })),
      runnerCache: runners.size, backfill, replayed,
      animation: runtime.animation?.(), machinePoints: runtime.machinePoints?.(), render: debug.place?.().render,
    };
  };
  return venue;
}
