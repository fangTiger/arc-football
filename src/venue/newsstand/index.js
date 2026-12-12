import { defineVenue } from '../define.js';
import { createNewsFeed } from './feed.js';
import { createNewsHud } from './hud.js';
import { createNewsScene } from './scene.js';
import { eqnSource } from './sources/eqn.js';
import './style.css';

export function loadNewsstand() {
  const id = 'newsstand';
  let interior;
  const venue = defineVenue({
    id,
    load: async () => ({
      createInterior() {
        const street = createNewsScene();
        const feed = createNewsFeed({ onChange(state) { hud.update(state); street.onNews(state); } });
        const hud = createNewsHud({ source: eqnSource, filter: feed.filter, more: feed.more });
        interior = {
          ...street,
          mountHud: shell => shell.append(hud.root),
          closeDetail: hud.closeDetail,
          showFacility: hud.showFacility,
          localize() { street.localize(); hud.localize(); },
          resume() { hud.reset(); feed.start(); },
          suspend: feed.stop,
          stats() {
            const { status, ...data } = feed.stats();
            return { ...data, ...street.stats(), request: status };
          },
          dispose() { hud.dispose(); street.dispose(); interior = undefined; },
        };
        return interior;
      },
    }),
  });
  const debug = (window.__debug ??= {});
  const other = debug.venue;
  debug.venue = name => name === id ? (interior && { ...interior.stats(), render: debug.place?.().render }) : other?.(name);
  return venue();
}
