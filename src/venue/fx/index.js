import './i18n.js';
import './fx.css';
import { defineVenue } from '../define.js';
import { createFxBackfill } from './config.js';
import { fxHud } from './hud.js';
import { createFxRules, PERIOD_MS, summarize } from './rules.js';
import { createInterior } from './scene.js';

export async function loadFx(net, feedStatus) {
  const id = 'fx';
  const runtime = {};
  const read = createFxBackfill();
  const venue = await defineVenue({
    id, load: async () => ({ createInterior: context => {
      const interior = createInterior({ ...context, runtime });
      runtime.animation = interior.stats;
      return interior;
    } }),
    desktopSnapshot(events, { coverage, defer }) {
      if (events.length) defer('funding', async signal => {
        const { events: funding } = await read({ net, fromBlock: coverage.fromBlock, head: coverage.toBlock,
          now: coverage.toMs, signal });
        return funding;
      });
      return events;
    },
    rules: {
      ...createFxRules(),
      context: () => ({ blockSeconds: feedStatus?.()?.blockTime }),
      select: (raw, compound) => {
        const funding = new Set([...raw.filter(event => event.kind === 'fx.step2'), ...compound.filter(event => event.kind === 'fx.settle')]
          .map(event => event.hash));
        return [
          ...raw.filter(event => event.kind.startsWith('fx.') || event.kind === 'eurc.transfer' ||
            (event.kind === 'usdc.transfer' && funding.has(event.hash))),
          ...compound.filter(event => event.kind === 'fx.settle'),
        ];
      },
    },
    period: { lengthMs: PERIOD_MS, refreshMs: 1000, paintOnRefresh: false },
    history: { kinds: ['fx.settle'] },
    backfill: (_, _retained, options) => {
      const status = feedStatus?.();
      return read({ ...options, net, head: options.head ?? (status?.head || undefined), blockSeconds: options.blockSeconds ?? status?.blockTime });
    },
    hud: data => fxHud(data, runtime),
  })();
  const debug = (window.__debug ??= {});
  const other = debug.venue;
  debug.venue = name => {
    if (name !== id) return other?.(name);
    const { period, history, state, backfill, replayed } = venue.stats();
    return {
      period, score: summarize(state, period), history,
      tradeCount: state.trades.size, seats: Object.fromEntries(state.seats), backfill, replayed,
      lastPrice: state.latest?.rate ?? null, latest: state.latest, replay: state.replay, animation: runtime.animation?.(), render: debug.place?.().render,
    };
  };
  return venue;
}
