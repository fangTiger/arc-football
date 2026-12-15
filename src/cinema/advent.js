import { ADVENT } from '../season/xmas/advent-content.js';
import { episodeBySlug, isReleased } from './catalog.js';

export function adventScreenings(date, released = episode => isReleased(episode)) {
  const openDay = date.getMonth() === 11 ? Math.min(date.getDate(), 24) : date.getMonth() === 0 ? 24 : 0;
  return ADVENT.flatMap(([, slug], index) => {
    const episode = episodeBySlug(slug), day = index + 1;
    if (!episode || !released(episode)) return [];
    return [{ day, episode: day <= openDay ? episode : undefined }];
  });
}

export function adventMarquee(date, released) {
  if (date.getMonth() !== 11 || date.getDate() > 24) return;
  return adventScreenings(date, released).find(row => row.day === date.getDate())?.episode;
}
