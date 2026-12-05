import './i18n.js';
import './lighthouse.css';
import { defineVenue } from '../define.js';
import { lighthouseHud } from './hud.js';
import { createLighthouseRules, WATCH_MS } from './rules.js';
import { createInterior } from './scene.js';

export async function loadLighthouse(city, net) {
  const runtime = {};
  const venue = await defineVenue({
    id: 'lighthouse',
    load: async () => ({ createInterior: context => createInterior({ ...context, city, runtime }) }),
    rules: createLighthouseRules({ net }),
    period: { lengthMs: WATCH_MS },
    history: { kinds: ['whale'], minutes: 60 },
    hud: data => lighthouseHud(data, { net, report: runtime.report }),
  })();

  const debug = (window.__debug ??= {});
  const other = debug.venue;
  debug.venue = name => {
    if (name !== venue.id) return other?.(name);
    const { state, replayed } = venue.stats();
    const { start, end, actions } = state.watch;
    return {
      watch: { start, end, count: actions.length },
      totals: { ...state.totals },
      whales: state.whales.size,
      replayed,
      render: { ...debug.place?.().render, beam: city.beamState() },
    };
  };
  return venue;
}
