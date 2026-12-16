import { bus } from '../bus.js';
import { adventScreenings } from './advent.js';
import { button, el, local } from './ui.js';
import { lang } from '../i18n.js';
import { cancelYuleFromCinema, requestYuleFromCinema } from '../season/xmas/house/entry.js';
import { loadingFrame, primeCinemaHouseLoading } from '../season/xmas/house/loading.js';
import './advent.css';

export function createAdventProgram({ program, context, play, state, hearth }) {
  const section = el('section', 'cinema-advent'), header = el('header');
  const heading = el('h2'), entry = button('', async () => {
    const lesson = program.selected()?.slug;
    const waiting = primeCinemaHouseLoading(() => context.go('map'), cancelYuleFromCinema);
    await loadingFrame();
    if (!waiting()) return;
    requestYuleFromCinema(() => context.go('cinema', { lesson }));
    context.go('map');
  }, 'cinema-yule-channel');
  const doors = el('ol', 'cinema-advent-doors');
  header.append(heading);
  if (hearth) header.append(entry);
  section.append(header, doors);
  program.root.querySelector('.cinema-program-body').prepend(section);
  let date = state.date;
  function paint() {
    heading.textContent = local('降临放映', 'Advent Screenings');
    entry.textContent = local('炉火频道', 'Yule Log Channel');
    const format = new Intl.DateTimeFormat(lang(), { month: 'short', day: 'numeric' });
    const year = date.getFullYear() - Number(date.getMonth() === 0);
    doors.replaceChildren(...adventScreenings(date).map(({ day, episode, playable }) => {
      const label = format.format(new Date(year, 11, day));
      const item = el('li');
      if (playable) {
        const pick = button('', () => play(episode), 'cinema-advent-episode');
        pick.append(el('time', '', label), el('span', '', episode.title[lang()]));
        item.append(pick);
      } else {
        item.append(el('time', '', label), el('span', '', episode.title[lang()]),
          el('small', '', local('暂无片源', 'Media unavailable')));
      }
      item.dataset.day = day;
      return item;
    }));
  }
  const off = bus.on('lang', paint);
  paint();
  return {
    state(next) { date = next.date; paint(); },
    dispose() { off(); section.remove(); },
  };
}
