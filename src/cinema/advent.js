import { seasonPhase } from '../season/calendar.js';
import { ADVENT } from '../season/xmas/advent-content.js';
import { episodeBySlug, isReleased } from './catalog.js';

export function adventScreenings(date, released = episode => isReleased(episode)) {
  if (seasonPhase(date) === 'off') return [];
  return ADVENT.map(([, slug], index) => {
    const episode = episodeBySlug(slug);
    return { day: index + 1, episode, playable: released(episode) };
  });
}

export function adventMarquee(date, released) {
  const rows = adventScreenings(date, released);
  const featured = rows.find(row => date.getMonth() === 11 && row.day === date.getDate() && row.playable);
  return (featured ?? rows.find(row => row.playable))?.episode;
}
