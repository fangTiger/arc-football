import { episodeBySlug } from '../../cinema/catalog.js';
import { defineVenue } from '../define.js';
import { createProgram } from './hud.js';
import { createCinemaScene } from './scene.js';
import './style.css';

export async function loadCinema() {
  const build = defineVenue({
    id: 'cinema',
    load: async () => ({
      createInterior(context) {
        const room = createCinemaScene();
        const program = createProgram(context, room.select);
        const routeToEpisode = route => program.focus(episodeBySlug(route.params.get('lesson')));
        return {
          ...room,
          mountHud: shell => shell.append(program.root),
          resume({ route }) { routeToEpisode(route); },
          onRoute: routeToEpisode,
          localize() { room.localize(); program.localize(); },
        };
      },
    }),
  });
  const venue = await build();
  venue.disposeOnLeave = true;
  return venue;
}
