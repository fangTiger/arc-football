import './vault.css';
import { bus } from '../../bus.js';
import { defineVenue } from '../define.js';
import { createVaultBackfill } from './config.js';
import { vaultHud } from './hud.js';
import { dayNumber } from './report.js';
import { initialState, pairVault, reduceVault, summarizeVault, vaultRows, VAULT_PERIOD_MS } from './rules.js';
import { createInterior } from './scene.js';

const supplyKinds = ['mint', 'burn', 'supply.reason'];
const read = createVaultBackfill();

export async function loadVault(net) {
  const id = 'vault', runtime = {};
  let replaySupply;
  const venue = await defineVenue({
    id, desktopSnapshot: true,
    load: async () => ({ createInterior: context => {
      replaySupply = true;
      const interior = createInterior({ ...context, runtime });
      runtime.animation = interior.stats;
      runtime.facilityPoints = interior.facilityPoints;
      return interior;
    } }),
    rules: {
      initialState, reduce: reduceVault,
      select: (_raw, events) => events.filter(event => event.kind === 'vault' || supplyKinds.includes(event.kind)),
      context: () => {
        if (!replaySupply) return {};
        replaySupply = false;
        return { supplyHistory: bus.history({ kinds: supplyKinds }) };
      },
    },
    period: { lengthMs: VAULT_PERIOD_MS },
    history: { kinds: ['vault'], source: 'bridge' },
    backfill: (_context, retained, options) => read({ net, retained, ...options }),
    hud: data => vaultHud(data, runtime, net),
  })();
  const debug = (window.__debug ??= {});
  const other = debug.venue;
  debug.venue = name => {
    if (name !== id) return other?.(name);
    const { period, history, state, backfill, replayed } = venue.stats();
    const score = summarizeVault(state, period);
    const rows = vaultRows(state), pairs = pairVault(state, rows);
    return {
      period: { ...period, day: dayNumber(period.start), history: history.map(({ start, end }) => ({ start, end })) },
      score: { deposited: Number(score.depositRaw) / 1e6, withdrawn: Number(score.withdrawRaw) / 1e6,
        net: Number(score.netRaw) / 1e6, hottest: score.hottest, batches: score.batches, nonUsdc: score.nonUsdc },
      actions: rows.length,
      pairs: { matched: pairs.filter(pair => pair.supplyRef).length, total: pairs.length },
      backfill, replayed, animation: runtime.animation?.(), facilityPoints: runtime.facilityPoints?.(), render: debug.place?.().render,
    };
  };
  return venue;
}
