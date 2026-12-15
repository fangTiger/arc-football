import { playEpisodes } from '../../cinema/open.js';
import { episodeBySlug } from '../../cinema/catalog.js';
import { cinemaVisit } from '../../cinema/releases.js';
import { defineVenue } from '../define.js';
import { createProgram } from './hud.js';
import { createCinemaScene } from './scene.js';
import { createScreening } from './screening.js';
import './style.css';

export async function loadCinema() {
  const build = defineVenue({
    id: 'cinema',
    load: async () => ({
      createInterior(context) {
        const room = context.engine.webgl ? createCinemaScene((center, bottom) => {
          screening.root.style.setProperty('--cinema-screen-center', center * 100 + '%');
          screening.root.style.setProperty('--cinema-screen-bottom', bottom * 100 + '%');
        }) : null;
        const program = createProgram(context, ep => screening.select(ep));
        const screening = createScreening(context, room, program);
        const debug = window.__debug ??= {};
        if (room) debug.cinema = room.hostStats;
        const routeToEpisode = route => {
          screening.bind(context.place.signal);
          program.focus(episodeBySlug(route.params.get('ep') ?? route.params.get('lesson')));
        };
        return {
          ...room,
          seasonProgram: { program, context, play: ep => room ? screening.playEpisode(ep) : playEpisodes([ep], context) },
          mountHud(shell) {
            shell.classList.toggle('cinema-fallback', !room);
            shell.append(program.root, program.toggle, screening.root);
          },
          showFacility(_tab, note) { program.showFacility(note); },
          resume({ route }) { cinemaVisit.enter(); routeToEpisode(route); },
          onRoute: routeToEpisode,
          suspend() { cinemaVisit.leave(); },
          localize() { room?.localize(); program.localize(); screening.localize(); },
          dispose() {
            screening.dispose();
            room?.dispose();
            if (debug.cinema === room?.hostStats) delete debug.cinema;
          },
        };
      },
    }),
  });
  const venue = await build();
  venue.disposeOnLeave = true;
  return venue;
}
